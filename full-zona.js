/* La neu en xifres · full «Com va l'hivern» d'una zona (panell.html?zona=…), en A4 vertical, per imprimir o compartir.
 *
 * No calcula cap xifra d'avui pel seu compte: la superfície surt d'actual.json, i la posició entre temporades i el % de
 * l'habitual, de serie-s2.js (com la portada). La cota, la confiança i l'edat de la dada, de les funcions de panell.html.
 * Prova: .github/scripts/prova_full_zona.py (les vuit zones, contra la fitxa de zona de la portada).
 *
 * Xifres pròpies del full, totes amb la sèrie dia a dia de serie-s2.js:
 * - «El dia amb més neu»: la imatge clara de la temporada amb més superfície nevada (no hi compten els dies interpolats).
 * - «Mes a mes»: mitjana diària d'enguany i de les altres temporades, només amb els dies que tenen totes dues xifres (10 o més).
 * - «El mateix dia, altres hiverns»: el valor de cada temporada el dia que es compara.
 */
window.fullZona = function (P) {
  'use strict';
  var L = P.L, T = P.T, nf = P.nf, fw = P.fw, S2 = window.neuS2, NB = '\u00a0';
  var TOT = "Tota l'àrea", MIN_DIES_MES = 10;
  var X = {
    ca: { titol: 'Com va l\'hivern', noms: { "Tota l'àrea": 'Tot el Pirineu català' }, comp: 'Comparteix la imatge', torna: '← La zona al mapa',
      jud: { molt_menys: 'Molta menys neu de l\'habitual per a l\'època', menys: 'Menys neu de l\'habitual per a l\'època', normal: 'Neu dins del que és normal per a l\'època', mes: 'Més neu de l\'habitual per a l\'època', molt_mes: 'Molta més neu de l\'habitual per a l\'època' },
      kmDia: '{0} de neu el {1}', cota: 'La cota de neu era cap als {0}\u00a0m.', inici: 'La neu començava cap als {0}\u00a0m.',
      poc: 'En aquesta imatge no es veia el {0}\u00a0% de la zona: per això no es compara amb altres dies.',
      kSup: 'Superfície nevada', dSup: '{0}\u00a0% de la zona', dSupT: '{0}\u00a0% del terreny per sobre de 1.000\u00a0m', kMax: 'El dia amb més neu', dMax: '{0}, fins ara aquest hivern', dHab: '{0}\u00a0% de l\'habitual', dMitj: 'per aquesta data, de mitjana {0}\u00a0km²', sense: 'encara sense prou dades', tapada: 'massa tapada per comparar-la',
      g: 'La temporada, dia a dia', gE: 'km² de neu', enguany: 'Aquest hivern', mitj: 'Mitjana {0}', rang: 'Del mínim al màxim', imatge: 'Imatge clara',
      m: 'On hi ha neu', mP: 'En blau clar, la neu de la imatge del {0}. La línia blanca és el límit de la zona.', mPT: 'En blau clar, la neu de la imatge del {0}, i els límits de les set zones.', mC: 'Més pàl·lida, la neu a clapes, que no compta als km².', mE: 'Les zones de l\'est ja tenen una imatge del {0}, als seus fulls.', mO: 'Sota els núvols, sense color; en negre, fora de la imatge.', mPE: 'En blau clar, la neu de la imatge del {0}. La línia blanca és el límit de la zona. Sota els núvols, sense color.',
      a: 'El mateix dia, cada hivern', aP: 'Km² de neu el {0}. Entre dues imatges clares, el valor s\'interpola.', aF: 'Sense imatges prou seguides per aquesta data: {0}.', aNo: 'Encara no hi ha prou imatges clares per comparar aquest hivern amb els altres.',
      mm: 'Mes a mes', mmC: ['Mes', 'Enguany', 'Mitjana', '% de l\'habitual'], mmP: 'Mitjana diària en km², amb els dies que es poden comparar amb 3 temporades o més.', mmNo: 'Encara no hi ha cap mes amb {0} dies per comparar.', fins: 'fins al dia {0}',
      est: 'Gruix a les estacions (XEMA)', estP: 'Meteocat. Estacions de 1.400\u00a0m o més.', rosa: 'Per orientació i altitud', rosaP: '% nevat. De fora a dins: 1.500–1.800, 1.800–2.100, 2.100–2.400, 2.400–2.700 i més de 2.700\u00a0m.',
      n: '<b>D\'on surt.</b> Neu vista pel satèl·lit Sentinel-2 (ESA/Copernicus) per sobre de 1.000\u00a0m, comparada amb el mateix dia de les altres temporades des del 2017. És superfície nevada, no gruix. Zones nivoclimàtiques de l\'ICGC. <b>Per sortir a la muntanya</b>, consulta el butlletí de perill d\'allaus de l\'ICGC a bpa.icgc.cat: aquest full no diu si un lloc és segur.', altres: 'Altres zones', tots: 'Totes les zones' },
    es: { titol: 'Cómo va el invierno', noms: { "Tota l'àrea": 'Todo el Pirineo catalán', Prepirineu: 'Prepirineo' }, comp: 'Compartir la imagen', torna: '← La zona en el mapa',
      jud: { molt_menys: 'Mucha menos nieve de lo habitual para la época', menys: 'Menos nieve de lo habitual para la época', normal: 'Nieve dentro de lo normal para la época', mes: 'Más nieve de lo habitual para la época', molt_mes: 'Mucha más nieve de lo habitual para la época' },
      kmDia: '{0} de nieve el {1}', cota: 'La cota de nieve estaba hacia los {0}\u00a0m.', inici: 'La nieve empezaba hacia los {0}\u00a0m.',
      poc: 'En esta imagen no se veía el {0}\u00a0% de la zona: por eso no se compara con otros días.',
      kSup: 'Superficie nevada', dSup: '{0}\u00a0% de la zona', dSupT: '{0}\u00a0% del terreno por encima de 1.000\u00a0m', kMax: 'El día con más nieve', dMax: '{0}, hasta ahora este invierno', dHab: '{0}\u00a0% de lo habitual', dMitj: 'para esta fecha, de media {0}\u00a0km²', sense: 'todavía sin datos suficientes', tapada: 'demasiado cubierta para compararla',
      g: 'La temporada, día a día', gE: 'km² de nieve', enguany: 'Este invierno', mitj: 'Media {0}', rang: 'Del mínimo al máximo', imatge: 'Imagen despejada',
      m: 'Dónde hay nieve', mP: 'En azul claro, la nieve de la imagen del {0}. La línea blanca es el límite de la zona.', mPT: 'En azul claro, la nieve de la imagen del {0}, y los límites de las siete zonas.', mC: 'Más pálida, la nieve a manchas, que no cuenta en los km².', mE: 'Las zonas del este ya tienen una imagen del {0}, en sus hojas.', mO: 'Bajo las nubes, sin color; en negro, fuera de la imagen.', mPE: 'En azul claro, la nieve de la imagen del {0}. La línea blanca es el límite de la zona. Bajo las nubes, sin color.',
      a: 'El mismo día, cada invierno', aP: 'Km² de nieve el {0}. Entre dos imágenes despejadas, el valor se interpola.', aF: 'Sin imágenes lo bastante seguidas para esta fecha: {0}.', aNo: 'Todavía no hay suficientes imágenes despejadas para comparar este invierno con los demás.',
      mm: 'Mes a mes', mmC: ['Mes', 'Este año', 'Media', '% de lo habitual'], mmP: 'Media diaria en km², con los días que se pueden comparar con 3 temporadas o más.', mmNo: 'Todavía no hay ningún mes con {0} días para comparar.', fins: 'hasta el día {0}',
      est: 'Espesor en las estaciones (XEMA)', estP: 'Meteocat. Estaciones de 1.400\u00a0m o más.', rosa: 'Por orientación y altitud', rosaP: '% nevado. De fuera a dentro: 1.500–1.800, 1.800–2.100, 2.100–2.400, 2.400–2.700 y más de 2.700\u00a0m.',
      n: '<b>De dónde sale.</b> Nieve vista por el satélite Sentinel-2 (ESA/Copernicus) por encima de 1.000\u00a0m, comparada con el mismo día de las otras temporadas desde 2017. Es superficie nevada, no espesor. Zonas nivoclimáticas del ICGC. <b>Para salir a la montaña</b>, consulta el boletín de peligro de aludes del ICGC en bpa.icgc.cat: esta hoja no dice si un lugar es seguro.', altres: 'Otras zonas', tots: 'Todas las zonas' },
    en: { titol: 'How winter is going', noms: { "Tota l'àrea": 'Whole Catalan Pyrenees', Prepirineu: 'Pre-Pyrenees' }, comp: 'Share the image', torna: '← The zone on the map',
      jud: { molt_menys: 'Much less snow than normal for the time of year', menys: 'Less snow than normal for the time of year', normal: 'Snow within the normal range for the time of year', mes: 'More snow than normal for the time of year', molt_mes: 'Much more snow than normal for the time of year' },
      kmDia: '{0} of snow on {1}', cota: 'The snow line was at around {0}\u00a0m.', inici: 'Snow started at around {0}\u00a0m.',
      poc: '{0}\u00a0% of the zone could not be seen in this image, so it is not compared with other days.',
      kSup: 'Snow-covered area', dSup: '{0}\u00a0% of the zone', dSupT: '{0}\u00a0% of the ground above 1,000\u00a0m', kMax: 'Snowiest day', dMax: '{0}, so far this winter', dHab: '{0}\u00a0% of normal', dMitj: 'for this date, {0}\u00a0km² on average', sense: 'not enough data yet', tapada: 'too cloudy to compare',
      g: 'The season, day by day', gE: 'km² of snow', enguany: 'This winter', mitj: '{0} mean', rang: 'Minimum to maximum', imatge: 'Clear image',
      m: 'Where the snow is', mP: 'In light blue, snow in the image from {0}. The white line is the zone boundary.', mPT: 'In light blue, snow in the image from {0}, with the boundaries of the seven zones.', mC: 'Paler: patchy snow, not counted in the km².', mE: 'The eastern zones already have an image from {0}, on their own sheets.', mO: 'Under cloud, no colour; in black, outside the image.', mPE: 'In light blue, snow in the image from {0}. The white line is the zone boundary. Under cloud, no colour.',
      a: 'Same day, every winter', aP: 'Km² of snow on {0}. Values between two clear images are interpolated.', aF: 'No images close enough to this date: {0}.', aNo: 'There are not enough clear images yet to compare this winter with the others.',
      mm: 'Month by month', mmC: ['Month', 'This year', 'Mean', '% of normal'], mmP: 'Daily mean in km², using the days that can be compared with 3 or more seasons.', mmNo: 'No month has {0} comparable days yet.', fins: 'up to the {0}',
      est: 'Snow depth at stations (XEMA)', estP: 'Meteocat. Stations at 1,400\u00a0m or higher.', rosa: 'By aspect and elevation', rosaP: '% snow cover. Outside to centre: 1,500–1,800, 1,800–2,100, 2,100–2,400, 2,400–2,700 and above 2,700\u00a0m.',
      n: '<b>Where it comes from.</b> Snow seen by the Sentinel-2 satellite (ESA/Copernicus) above 1,000\u00a0m, compared with the same day in the other seasons since 2017. It is snow-covered area, not depth. ICGC snow-climate zones. <b>Before heading out</b>, check the ICGC avalanche bulletin at bpa.icgc.cat: this sheet does not say whether a place is safe.', altres: 'Other zones', tots: 'All zones' }
  }[L];

  // ---------- Dades ----------
  var act = P.act, dies = P.serie, zona = P.zona, z = act.zones[zona], im = act.data, temp = S2.temporadaDe(im), esTot = zona === TOT;
  var nom = X.noms[zona] || zona, a0 = Number(temp.slice(0, 4)), INI = Date.UTC(a0, 10, 1), DIA = 86400000;
  var tapada = z.pct_sense_dades > S2.MAX_TAPAT;
  var anys = S2.altresTemporades(dies, temp), series = {};
  anys.forEach(function (t) { series[t] = S2.interpola(dies, zona, t); });
  var altres = anys.map(function (t) { return series[t]; }).filter(Boolean), meva = S2.interpola(dies, zona, temp) || [];
  var mitjana = [], minim = [], maxim = [];
  for (var i = 0; i <= S2.N; i++) {
    var v = altres.map(function (s) { return s[i]; }).filter(function (x) { return x != null; }), ok = v.length >= 3;
    mitjana.push(ok ? S2.mitjana(altres, i) : null); minim.push(ok ? Math.min.apply(null, v) : null); maxim.push(ok ? Math.max.apply(null, v) : null);
  }
  var h = tapada ? null : S2.habitual(dies, zona, temp);
  // Àrea de la zona i regla de «poca neu» de la portada (index.html areaDe i habitualZona): amb una mitjana per sota del 5 % de la zona,
  // el % de l'habitual salta massa d'una imatge a l'altra i es donen els km²
  var area = P.areaDe(dies, zona);
  function esPoca(m) { return m < S2.MIN_MITJANA || !!area && m < P.POCA * area; }
  var poca = !!h && esPoca(h.mitjana);
  if (h) { h.km = h.valor; }      // el nom que fa servir pctHab (panell.html): «< 1 %», mai «0 %» si hi ha neu
  function iso(k) { return new Date(INI + k * DIA).toISOString().slice(0, 10); }
  function diaMes(d) {
    var p = d.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString(P.LOCD, { day: 'numeric', month: 'long', timeZone: 'UTC' });
  }
  function mesNom(k, curt) { return new Date(Date.UTC(2026, 10 + k, 15)).toLocaleDateString(P.LOCD, { month: curt ? 'short' : 'long', timeZone: 'UTC' }); }
  function kmNeu(km) { return km > 0 && km < 1 ? '< 1' : nf(km); }       // com la portada (kmNeu)
  function html(t) { return String(t).replace(/</g, '&lt;'); }

  // Les imatges clares de la temporada i la de més neu
  var punts = dies.filter(function (d) { return S2.temporadaDe(d.data) === temp && S2.diaUtil(d, zona, im) && !(d.data === im && tapada); })
    .map(function (d) { return { d: d.data, k: Math.round((Date.parse(d.data + 'T00:00:00Z') - INI) / DIA), km: d.zones[zona].neu_est_ha / 100 }; });
  var pic = punts.reduce(function (a, b) { return !a || b.km > a.km ? b : a; }, null);

  // Mes a mes: només els dies amb valor d'enguany i mitjana de les altres temporades
  var mesos = [];
  for (var m = 0; m < 7; m++) {
    var k0 = Math.round((Date.UTC(a0, 10 + m, 1) - INI) / DIA), k1 = Math.round((Date.UTC(a0, 11 + m, 1) - INI) / DIA), n = 0, sa = 0, sm = 0, ult = 0;
    for (var k = k0; k < k1; k++) { if (meva[k] != null && mitjana[k] != null) { n++; sa += meva[k]; sm += mitjana[k]; ult = k; } }
    if (n >= MIN_DIES_MES) { mesos.push({ m: m, ara: sa / n, mitj: sm / n, pct: esPoca(sm / n) || !sm ? null : Math.round(100 * sa / sm), fins: ult < k1 - 1 && im.slice(0, 7) === iso(ult).slice(0, 7) ? iso(ult) : null }); }
  }

  // ---------- Frase i xifres (les mateixes regles que «Hi ha neu al Pirineu?» i la fitxa de zona de la portada) ----------
  var ct = P.cotes(z), perInici = /^≈/.test(ct.tot), jud = h && S2.judici(h.r, h.terc);
  var veredicte = h && !poca && h.darrer && h.vals.length >= 5 ? X.jud[jud] : null;
  var kmTxt = kmNeu(z.neu_est_ha / 100) + NB + 'km²', dadaKm = fw(X.kmDia, kmTxt, diaMes(im));
  var cotaNum = ct.sense ? null : ct.tot.replace(/^≈\s*/, '');
  var fraseCota = tapada || ct.sense || !/^\d/.test(cotaNum) || cotaNum.replace(/\D/g, '') === '1000' ? '' : fw(perInici ? X.inici : X.cota, cotaNum);
  if (tapada) { veredicte = null; dadaKm = fw(X.poc, nf(z.pct_sense_dades)); } else { dadaKm += '.'; }
  var cl = !h || poca ? '' : /menys/.test(jud) ? 'baix' : /mes/.test(jud) ? 'alt' : '';
  var pos = h && h.posicio, avui = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  var enCurs = S2.dinsTemporada(avui) && S2.temporadaDe(avui) === temp;      // a l'estiu, l'última imatge és d'un hivern que ja s'ha acabat
  // Abans de la primera imatge del novembre, l'última és de l'hivern passat: ni «aquest hivern» ni «enguany», sinó «2025-26»
  var tempT = a0 + '-' + String(a0 + 1).slice(-2), esteT = enCurs ? X.enguany : tempT;
  if (!enCurs) { X.mmC = X.mmC.slice(); X.mmC[1] = tempT; }
  var xifres = [
    [X.kSup, kmTxt, fw(esTot ? X.dSupT : X.dSup, P.pctNevat(z).replace('&lt;', '<')), ''],
    pos ? [T.k.pos, P.posTxt(pos), T.posD + (poca ? '' : ' · ' + fw(X.dHab, P.pctHab(h)).replace('&lt;', '<')), cl]
      : !h ? [T.k.hab, '–', tapada ? X.tapada : X.sense, '']
        : poca ? [T.k.hab, nf(h.valor) + NB + 'km²', fw(X.dMitj, nf(h.mitjana)) + (h.darrer ? '' : ' · ' + diaMes(iso(h.k))), '']
          : [T.k.hab, P.pctHab(h).toString().replace('&lt;', '<') + NB + '%', T.jud[jud] + (h.vals.length < 5 ? ' (' + fw(T.poques, h.vals.length) + ')' : '') + (h.darrer ? '' : ' · ' + diaMes(iso(h.k))), cl],
    [perInici ? T.k.inici : T.k.cota, ct.sense ? '–' : ct.tot === '–' ? '–' : ct.tot + NB + 'm', ct.sense ? T.poca : ct.tot === '–' ? T.dispersa
      : fw(T.obaga, ct.or.N !== '–' ? ct.or.N + NB + 'm' : '–', ct.or.S !== '–' ? ct.or.S + NB + 'm' : T.poca), ''],
    [X.kMax, pic ? kmNeu(pic.km) + NB + 'km²' : '–', pic ? enCurs ? fw(X.dMax, diaMes(pic.d)) : diaMes(pic.d) : X.sense, '']
  ];

  // ---------- Gràfics (SVG: nítids al paper, i serveixen també per a la imatge de compartir) ----------
  var CLAR = { ara: '#1d4ed8', mitj: '#5b6475', banda: '#dbe6f4', reixa: '#e3eaf3', text: '#4b5566', fons: '#fff', altres: '#a9bdd6' };
  var FOSC = { ara: '#7dd8ff', mitj: '#c9d8ee', banda: 'rgba(156,200,255,.24)', reixa: 'rgba(255,255,255,.14)', text: '#d3e1f5', fons: '#0b2347', altres: '#6f8fbb' };
  function pas(top) { var p = Math.pow(10, Math.floor(Math.log(top) / Math.LN10)); return [p / 5, p / 2, p, 2 * p].filter(function (q) { return top / q <= 5; })[0]; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  function trams(l) { var out = [], c = []; l.forEach(function (v, i) { if (v == null) { if (c.length) { out.push(c); } c = []; } else { c.push(i); } }); if (c.length) { out.push(c); } return out; }
  function grafic(W, H, F, c, cls) {
    var esq = 3.1 * F, baix = 1.9 * F, dalt = 0.8 * F, w = W - esq - 2, hh = H - baix - dalt, top = 0;
    [maxim, meva].forEach(function (l) { l.forEach(function (v) { if (v > top) { top = v; } }); }); top = Math.max(top * 1.04, 1);
    var x = function (i) { return (esq + i / S2.N * w).toFixed(1); }, y = function (v) { return (dalt + hh - v / top * hh).toFixed(1); }, s = '', p = pas(top);
    for (var v = 0; v <= top; v += p) { s += '<path d="M' + esq + ' ' + y(v) + 'H' + W + '" stroke="' + c.reixa + '"/><text x="' + (esq - 0.4 * F) + '" y="' + (Number(y(v)) + 0.34 * F) + '" text-anchor="end">' + nf(v, p < 1 ? 1 : 0) + '</text>'; }
    for (var mm = 0; mm < 7; mm++) {
      var i0 = (Date.UTC(a0, 10 + mm, 1) - INI) / DIA, i1 = (Date.UTC(a0, 11 + mm, 1) - INI) / DIA;
      s += (mm ? '<path d="M' + x(i0) + ' ' + dalt + 'V' + (dalt + hh) + '" stroke="' + c.reixa + '"/>' : '') + '<text x="' + x((i0 + i1) / 2) + '" y="' + (H - 0.5 * F) + '" text-anchor="middle">' + esc(mesNom(mm, true)) + '</text>';
    }
    var lin = function (l) { return trams(l).map(function (t) { return 'M' + t.map(function (i) { return x(i) + ' ' + y(l[i]); }).join('L'); }).join(''); };
    s += '<path fill="' + c.banda + '" d="' + trams(maxim).map(function (t) { return 'M' + t.map(function (i) { return x(i) + ' ' + y(maxim[i]); }).join('L') + 'L' + t.slice().reverse().map(function (i) { return x(i) + ' ' + y(minim[i]); }).join('L') + 'Z'; }).join('') + '"/>' +
      '<path fill="none" stroke="' + c.mitj + '" stroke-width="' + 0.14 * F + '" stroke-dasharray="' + 0.5 * F + ' ' + 0.4 * F + '" d="' + lin(mitjana) + '"/>' +
      '<path fill="none" stroke="' + c.ara + '" stroke-width="' + 0.27 * F + '" stroke-linejoin="round" stroke-linecap="round" d="' + lin(meva) + '"/>';
    punts.forEach(function (q, n) { s += '<circle cx="' + x(q.k) + '" cy="' + y(q.km) + '" r="' + (n === punts.length - 1 ? 0.42 : 0.27) * F + '" fill="' + c.ara + '" stroke="' + c.fons + '" stroke-width="' + 0.1 * F + '"/>'; });
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="' + F + '" fill="' + c.text + '" role="img" aria-label="' + esc(X.g + ': ' + dadaKm).replace(/"/g, '&quot;') + '">' + s + '</svg>';
  }
  function barres() {
    if (!h) { return '<p class="pendent">' + (tapada ? dadaKm : X.aNo) + '</p>'; }
    var f = anys.map(function (t) { var s = series[t]; return { t: t, v: s ? s[h.k] : null }; }).concat([{ t: temp, v: h.valor, ara: true }]);
    var amb = f.filter(function (q) { return q.v != null; }), fora = f.filter(function (q) { return q.v == null; }), mx = Math.max.apply(null, amb.map(function (q) { return q.v; })) || 1;
    var et = function (t) { return t.slice(0, 5) + t.slice(-2); };
    return '<div class="fz-barres">' + amb.map(function (q) { return '<div' + (q.ara ? ' class="ara"' : '') + '><span>' + et(q.t) + '</span><i><u style="width:' + (100 * q.v / mx).toFixed(1) + '%"></u></i><b>' + html(kmNeu(q.v)) + '</b></div>'; }).join('') + '</div>' +
      '<p class="peu">' + fw(X.aP, diaMes(iso(h.k))) + (fora.length ? ' ' + fw(X.aF, fora.map(function (q) { return '<span class="fz-any">' + et(q.t) + '</span>'; }).join(', ')) : '') + '</p>';
  }
  // A l'A4, un mes per columna (la taula fa sempre la mateixa alçada); al mòbil, un mes per fila
  function taulaMesos() {
    if (!mesos.length) { return '<p class="pendent">' + fw(X.mmNo, MIN_DIES_MES) + '</p>'; }
    var gran = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); }, per = {}, i = [0, 1, 2, 3, 4, 5, 6];
    var pct = function (q) { return q.pct == null ? '–' : (q.pct === 0 && q.ara > 0 ? '&lt; 1' : nf(q.pct)) + NB + '%'; };
    mesos.forEach(function (q) { per[q.m] = q; });
    var fila = function (t, f, cl) { return '<tr' + (cl ? ' class="' + cl + '"' : '') + '><th scope="row">' + t + '</th>' + i.map(function (m) { return '<td>' + (per[m] ? f(per[m]) : '') + '</td>'; }).join('') + '</tr>'; };
    var u = mesos[mesos.length - 1];
    return '<table class="fz-mesos a4"><thead><tr><td></td>' + i.map(function (m) { return '<th scope="col">' + mesNom(m, true) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      fila(X.mmC[1], function (q) { return html(kmNeu(q.ara)); }, 'ara') + fila(X.mmC[2], function (q) { return html(kmNeu(q.mitj)); }) + fila(X.mmC[3], pct) + '</tbody></table>' +
      '<table class="fz-mesos mobil"><thead><tr>' + X.mmC.map(function (t) { return '<th scope="col">' + t + '</th>'; }).join('') + '</tr></thead><tbody>' + mesos.map(function (q) {
        return '<tr><th scope="row">' + gran(mesNom(q.m)) + '</th><td><b>' + html(kmNeu(q.ara)) + '</b></td><td>' + html(kmNeu(q.mitj)) + '</td><td>' + pct(q) + '</td></tr>';
      }).join('') + '</tbody></table><p class="peu">' + X.mmP + (u.fins ? ' ' + gran(mesNom(u.m)) + ', ' + fw(X.fins, L === 'en' ? P.posTxt({ lloc: Number(u.fins.slice(8)), de: '' }).replace(' of ', '') : Number(u.fins.slice(8))) + '.' : '') + '</p>';
  }

  // ---------- Full ----------
  var css = '@page{size:A4 portrait;margin:8mm}' +
    '.full.fz{width:210mm;height:297mm;padding:8mm;gap:3mm;font-size:9pt}' +
    '.fz .marca small{display:block;margin:0 0 1px;font-size:10pt}.fz .cap .marca{font-size:18pt}' +
    '.fz h2{text-transform:none;letter-spacing:0;font-size:10pt;margin-bottom:1.2mm}' +
    '.fz-frase{margin:0;font-size:12.5pt;line-height:1.35;color:#1d2330}.fz-frase b{color:var(--fosc)}' +
    '.fz .xifres{grid-template-columns:repeat(4,1fr);gap:2mm}.fz .xifra{padding:2mm 2.5mm}.fz .xifra b{font-size:15pt}.fz .xifra .et,.fz .xifra .d{font-size:7.6pt}' +
    '.fz-llegenda{display:flex;flex-wrap:wrap;gap:1mm 5mm;margin:0 0 1mm;font-size:8pt;color:var(--suau)}.fz-llegenda i{display:inline-block;width:6mm;margin-right:1.4mm;vertical-align:middle}' +
    '.fz-llegenda .l1{border-top:.8mm solid #1d4ed8}.fz-llegenda .l2{border-top:.4mm dashed #5b6475}.fz-llegenda .l3{height:3mm;background:#dbe6f4}.fz-llegenda .l4{width:2.2mm;height:2.2mm;border-radius:50%;background:#1d4ed8}' +
    '.fz-graf svg{display:block;width:100%;height:auto}' +
    '.fz-dues{display:grid;grid-template-columns:1.28fr 1fr;gap:3mm 6mm;flex:1;min-height:0;grid-template-rows:auto auto;align-content:space-between}.fz-dues>div{min-width:0}' +
    '.fz-mapa{display:block;max-width:100%;max-height:48mm;border-radius:1.5mm}.fz .a4{display:table}.fz svg.a4{display:block}.fz .mobil{display:none}.fz-mesos th{color:var(--suau);font-weight:400}.fz-mesos .ara td{font-weight:800;color:var(--fosc)}' +
    '.fz-barres{display:grid;gap:1mm}.fz-barres div{display:grid;white-space:nowrap;grid-template-columns:14mm 1fr 12mm;align-items:center;gap:1.5mm;font-size:8.4pt;font-variant-numeric:tabular-nums}.fz-barres i{height:3.4mm;background:#f1f5fa;border-radius:0 1mm 1mm 0}.fz-barres u{display:block;height:100%;min-width:.4mm;background:#a9bdd6;border-radius:0 1mm 1mm 0}.fz-barres b{font-weight:500;text-align:right}.fz-barres .ara{font-weight:800;color:var(--fosc)}.fz-barres .ara b{font-weight:800}.fz-barres .ara u{background:#1d4ed8}' +
    '.fz-any{white-space:nowrap}.fz .peu{font-size:7.4pt;margin-top:1mm}.fz table{font-size:8.6pt}.fz .estacions td,.fz .estacions th{font-size:8pt}.fz-seg{margin-top:3mm!important}' +
    '.fz .rosa{display:block;width:42mm;height:42mm}.fz .notes{font-size:7.6pt}.fz .peu-full{font-size:7pt;line-height:1.3}.fz .peu-full span+span{white-space:nowrap;margin-left:4mm}' +
    '.eines select{font:inherit;max-width:100%;padding:5px 8px;border-radius:8px;border:0;background:#fff;color:#0d3b7a}.eines .sec{background:#1d4ed8;color:#fff}' +
    '@media print{.full.fz{width:auto;height:280mm;padding:0 1px 0 0}}' +
    '@media screen and (max-width:900px){.full.fz{width:auto;height:auto;padding:14px 14px 24px;gap:18px;font-size:15px}.fz .cap .marca{font-size:25px}.fz .cap .marca small{font-size:15px}.fz h2{font-size:17px;margin-bottom:8px}.fz-frase{font-size:19px}' +
    '.fz .xifres{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fz .xifra{padding:9px 11px}.fz .xifra b{font-size:20px}.fz .xifra .et,.fz .xifra .d{font-size:13px}.fz-llegenda{font-size:13px;gap:4px 14px;margin-bottom:6px}.fz-llegenda i{width:22px;margin-right:6px}.fz-llegenda .l3{height:11px}.fz-llegenda .l4{width:9px;height:9px}' +
    '.fz .peu-full span+span{white-space:normal;overflow-wrap:anywhere;margin-left:0}.fz-dues{display:flex;flex-direction:column;gap:20px}.fz-mapa{max-height:none;width:100%;border-radius:10px}.fz .a4,.fz svg.a4{display:none}.fz table.mobil{display:table}.fz svg.mobil{display:block}.fz-barres{gap:6px}.fz-barres div{grid-template-columns:74px 1fr 54px;gap:8px;font-size:15px}.fz-barres i{height:16px}.fz .peu,.fz .notes,.fz .peu-full{font-size:13px;margin-top:6px}.fz table{font-size:15px}.fz-mesos td,.fz-mesos th{padding:8px 4px}.fz-mesos th{font-size:13px}.fz .estacions td,.fz .estacions th{font-size:13px}.fz-seg{margin-top:20px!important}.fz .rosa{width:min(100%,320px);height:auto}' +
    '.eines select{min-height:44px}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  // Tot el Pirineu, amb l'est d'una imatge més nova (act.est): es diu; una altra zona, que la data és la seva
  var nouE = esTot && act.est && act.est.data > im ? act.est.data : null;
  var cf = P.confianca(im, esTot ? act.visible : z.pct_sense_dades == null ? null : 100 - z.pct_sense_dades);
  var mapa = act.mapa && act.mapa.data === im && (esTot ? act.mapa.fitxer : (act.mapa.zones || {})[zona]);
  if (mapa) { mapa += '?v=' + encodeURIComponent(im); }
  // Una zona amb la imatge més nova que la de tota l'àrea (act.est) no té la foto retallada: el mapa es fa aquí
  var geoZ = P.geo && P.geo.features.filter(function (f) { return f.properties.nom === zona; })[0];
  var compost = !mapa && !esTot && act.est && act.est.data === im && act.est.mapa && geoZ && marcZona(geoZ.geometry);
  var rang = h ? h.rang : anys.length ? anys[0].slice(0, 4) + '–' + anys[anys.length - 1].slice(-4) : '';
  var url = P.web + 'panell.html?zona=' + P.slug + (L === 'ca' ? '' : '&idioma=' + L);
  document.getElementById('fulls').innerHTML = '<section class="full fz">' +
    '<div class="cap"><h1 class="marca"><small>' + X.titol + ' · ' + a0 + '-' + String(a0 + 1).slice(-2) + '</small>' + nom + '</h1><div class="dates"><b>' + fw(T.imatge, P.dt(im, true)) + '</b><br><span class="conf ' + cf.nivell + '">' + T.c.conf + ' ' + T.conf[cf.nivell] + '</span></div></div>' + P.edat(im, cf.dies, esTot ? nouE : act.est && im !== act.est.data && 'zona') +
    '<p class="fz-frase">' + (veredicte ? '<b>' + veredicte + '.</b> ' : '') + html(dadaKm) + (fraseCota ? ' ' + html(fraseCota) : '') + '</p>' +
    '<div class="xifres">' + xifres.map(function (q) { return '<div class="xifra"><span class="et">' + q[0] + '</span><b class="' + q[3] + '">' + html(q[1]) + '</b><span class="d">' + html(q[2]).replace(' · ', ' <br>') + '</span></div>'; }).join('') + '</div>' +
    '<div class="fz-graf"><h2>' + X.g + ' <span style="font-weight:400;color:var(--suau)">(' + X.gE + ')</span></h2><div class="fz-llegenda"><span><i class="l1"></i>' + esteT + '</span><span><i class="l4"></i>' + X.imatge + '</span><span><i class="l2"></i>' + fw(X.mitj, rang) + '</span><span><i class="l3"></i>' + X.rang + '</span></div><div id="fz-graf">' + grafic(735, 102, 10.6, CLAR, 'a4') + grafic(360, 230, 12, CLAR, 'mobil') + '</div></div>' +
    '<div class="fz-dues"><div><h2>' + X.m + '</h2>' + (mapa || compost ? '<img class="fz-mapa"' + ' src="' + (mapa || forat(compost)) + '" alt="' + (X.m + ': ' + nom).replace(/"/g, '&quot;') + '"><p class="peu">' + (mapa ? fw(esTot ? X.mPT : X.mP, diaMes(im)) + ' ' + X.mC + ' ' + X.mO + (nouE ? ' ' + fw(X.mE, diaMes(nouE)) : '') : fw(X.mPE, diaMes(im)) + ' ' + X.mC) + '</p>' : senseMapa()) + '</div>' +
      '<div><h2>' + X.a + '</h2>' + barres() + '</div>' +
      '<div><h2>' + X.mm + '</h2>' + taulaMesos() + '<h2 class="fz-seg">' + X.est + '</h2><div id="estacions"><p class="pendent">' + T.carregant + '</p></div><p class="peu">' + X.estP + '</p></div>' +
      '<div><h2>' + X.rosa + '</h2>' + (z.perfil ? P.rosa(z.perfil) : '') + '<p class="peu">' + X.rosaP + '</p></div></div>' +
    '<div class="notes"><p>' + X.n + '</p></div>' +
    '<div class="peu-full"><span>' + T.cita + ' ' + (compost ? T.fontsRelleu : T.fonts).replace(/(2017–)\d{4}/, '$1' + new Date().getFullYear()) + '</span><span>' + url + '</span></div></section>';
  document.title = X.titol + ' · ' + nom + ' · ' + P.dt(im, true);

  function senseMapa() { return '<p class="peu"><a href="./' + (L === 'ca' ? '' : L + '/') + 'index.html#zona=' + encodeURIComponent(zona) + '">' + T.mPort + '</a></p>'; }
  var img = document.querySelector('.fz-mapa');
  var mapaFet = compost ? mapaCompost(compost) : Promise.resolve(mapa);      // l'adreça de la imatge; res, si no n'hi ha
  function fora() { if (img) { img.nextElementSibling.outerHTML = senseMapa(); img.remove(); img = null; creixSiCal(); } }      // sense imatge, l'enllaç al mapa de la portada
  if (img) { img.addEventListener('error', fora); }
  if (compost) { mapaFet = mapaFet.then(function (u) { img.src = u; return u; }).catch(fora); }

  // A l'A4, el lloc que sobra se l'endú el gràfic de la temporada (735 unitats = 194 mm, gairebé 1 píxel per unitat). Es fa
  // un sol cop, quan ja hi ha la taula d'estacions (o l'avís que no ha arribat) i el mapa.
  var acabat = false;
  function creixSiCal() { if (!acabat) { return; } if (!img || img.complete) { creix(); } else { img.onload = creix; } }
  function creix() {
    var dues = document.querySelector('.fz-dues'), g4 = document.querySelector('#fz-graf svg.a4');
    if (!g4.getBoundingClientRect().height) { return; }
    var alt = [0, 1].map(function (f) { return Math.max.apply(null, [0, 1].map(function (c) { var q = dues.children[2 * f + c]; return q.lastElementChild.getBoundingClientRect().bottom - q.getBoundingClientRect().top; })); });
    // Des de l'alçada que té ara (si el mapa falla tard, es torna a mesurar). Si el full és molt ple, el gràfic s'aprima
    var h0 = Number(g4.getAttribute('height')), h1 = Math.max(102, Math.min(280, h0 + Math.floor(dues.getBoundingClientRect().height - alt[0] - alt[1] - 24)));
    if (h1 > h0 + 8 || h1 < h0) { g4.outerHTML = grafic(735, h1, 10.6, CLAR, 'a4'); }
  }

  // ---------- Barra: triar zona i compartir ----------
  var eines = document.querySelector('.eines'), tria = document.createElement('select');
  tria.setAttribute('aria-label', X.altres);
  [['aran', 'Aran - Franja Nord de la Pallaresa'], ['ribagorcana', 'Ribagorçana - Vall Fosca'], ['pallaresa', 'Pallaresa'], ['perafita', 'Perafita - Puigpedrós'], ['cadi', 'Vessant Nord del Cadí - Moixeró'], ['ter-freser', 'Ter - Freser'], ['prepirineu', 'Prepirineu'], ['tot', TOT]].forEach(function (q) {
    var o = document.createElement('option'); o.value = q[0]; o.textContent = X.noms[q[1]] || q[1]; o.selected = q[0] === P.slug; tria.appendChild(o);
  });
  tria.addEventListener('change', function () { location.search = '?zona=' + tria.value + '&idioma=' + L; });
  var bC = document.createElement('button'); bC.type = 'button'; bC.id = 'comparteix'; bC.className = 'sec'; bC.textContent = X.comp;
  eines.insertBefore(bC, eines.firstChild); eines.insertBefore(tria, bC);
  var torna = document.getElementById('torna'); torna.textContent = X.torna; torna.href = (L === 'ca' ? 'index.html' : L + '/index.html') + '#zona=' + encodeURIComponent(zona);

  // ---------- Mapa d'una zona a partir del mapa compost (dades/est/) ----------
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function latDe(y) { return (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI; }
  // El lloc del mapa mentre es dibuixa, perquè el full no es mogui: una imatge buida de la mateixa mida
  function forat(m) { return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + m.W + '" height="' + m.H + '"/>'); }
  // La caixa de la zona amb un marge d'1,5 km, com la dels mapes retallats de dades/mapa_neu_z*.jpg (scripts/actualitza_neu.py mapa_neu)
  function marcZona(g) {
    var polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates, m = { polis: polis, oest: 180, est: -180, sud: 90, nord: -90, W: 1600 };
    polis.forEach(function (pl) { pl[0].forEach(function (c) { m.oest = Math.min(m.oest, c[0]); m.est = Math.max(m.est, c[0]); m.sud = Math.min(m.sud, c[1]); m.nord = Math.max(m.nord, c[1]); }); });
    m.oest -= 0.018; m.est += 0.018; m.sud -= 0.0135; m.nord += 0.0135; m.yN = mercY(m.nord); m.yS = mercY(m.sud);
    m.H = Math.round(m.W * (m.yN - m.yS) / ((m.est - m.oest) * Math.PI / 180));
    return m;
  }
  // El relleu (dades/relleu, Copernicus DEM reduït a 60 m) ombrejat des del nord-oest i, a sobre, la neu en el mateix blau clar que els altres
  // mapes; fora de la zona, més fosc (i llis si el model del terreny no hi arriba pertot). Sota els núvols no s'hi pinta res. Torna l'adreça de la imatge (JPEG); sense la capa de neu, falla.
  function mapaCompost(m) {
    var W = m.W, H = m.H, PLA = 0.62, forats = false, em = act.est.mapa, v = '?v=' + encodeURIComponent(em.v || em.data);
    function toca(l) { return l[1][0] > m.sud && l[0][0] < m.nord && l[1][1] > m.oest && l[0][1] < m.est; }
    function llenc(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); }
    function px(lon) { return (lon - m.oest) / (m.est - m.oest) * W; }
    function py(lat) { return (m.yN - mercY(lat)) / (m.yN - m.yS) * H; }
    var parts = em.capes.neu_parts && em.capes.neu_parts.length ? em.capes.neu_parts : [{ fitxer: em.capes.neu, limits: em.limits }];
    var neu = Promise.all(parts.filter(function (p) { return toca(p.limits); }).map(function (p) { return carrega(p.fitxer + v).then(function (i) { return { i: i, l: p.limits }; }); }));
    var relleu = fetch('dades/relleu/index.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (I) {
      var F = 2, N = I.peca, pl = I.pas_lon * F, pa = I.pas_lat * F, x0 = Math.floor((m.oest - I.oest) / pl) - 1, y0 = Math.floor((I.nord - m.nord) / pa) - 1;
      var w = Math.ceil((m.est - I.oest) / pl) + 2 - x0, h = Math.ceil((I.nord - m.sud) / pa) + 2 - y0, z = new Float32Array(w * h);
      return Promise.all(I.nivells[F].filter(function (k) {
        var q = k.split('_'); return q[1] * N < x0 + w && (+q[1] + 1) * N > x0 && q[0] * N < y0 + h && (+q[0] + 1) * N > y0;
      }).map(function (k) {
        return carrega('dades/relleu/n' + F + '_' + k + '.webp').then(function (i) {
          var q = k.split('_'), dx = q[1] * N - x0, dy = q[0] * N - y0, w1 = i.naturalWidth, h1 = i.naturalHeight, c = llenc(w1, h1); c.drawImage(i, 0, 0);
          var d = c.getImageData(0, 0, w1, h1).data;
          for (var y = Math.max(0, -dy); y < Math.min(h1, h - dy); y++) { for (var x = Math.max(0, -dx); x < Math.min(w1, w - dx); x++) { var j = (y * w1 + x) * 4; z[(y + dy) * w + x + dx] = d[j] * 256 + d[j + 1]; } }
        });
      })).then(function () {
        forats = z.indexOf(0) >= 0;
        return function (lon, lat) {      // il·luminació (0-1) del punt, amb l'altitud interpolada entre cel·les
          var fx = (lon - I.oest) / pl - 0.5 - x0, fy = (I.nord - lat) / pa - 0.5 - y0, i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j, k = j * w + i;
          if (!z[k] || !z[k + 1] || !z[k + w] || !z[k + w + 1]) { return PLA; }      // fora del model del terreny
          var gx = ((z[k + 1] - z[k]) * (1 - b) + (z[k + w + 1] - z[k + w]) * b) / 46, gy = ((z[k + w] - z[k]) * (1 - a) + (z[k + w + 1] - z[k + 1]) * a) / 62;
          var l = (0.5 * gx * 1.3 + 0.5 * gy * 1.3 + 0.7071) / Math.sqrt(1 + 1.69 * (gx * gx + gy * gy));
          return Math.max(0, Math.min(1, l));
        };
      });
    }).catch(function () { return null; });      // sense relleu, la neu i el límit damunt d'un fons llis
    return Promise.all([neu, relleu]).then(function (r) {
      var c = llenc(W, H), cn = llenc(W, H), cz = llenc(W, H), y, x;
      cn.imageSmoothingEnabled = false;
      r[0].forEach(function (p) { var l = p.l, X0 = px(l[0][1]), Y0 = py(l[1][0]); cn.drawImage(p.i, X0, Y0, px(l[1][1]) - X0, py(l[0][0]) - Y0); });
      cz.beginPath(); m.polis.forEach(function (pl) { pl.forEach(function (an) { an.forEach(function (q, i) { cz[i ? 'lineTo' : 'moveTo'](px(q[0]), py(q[1])); }); cz.closePath(); }); });
      cz.fill('evenodd');
      var out = c.createImageData(W, H), o = out.data, n = cn.getImageData(0, 0, W, H).data, dz = cz.getImageData(0, 0, W, H).data;
      for (y = 0; y < H; y++) {
        var lat = latDe(m.yN - (y + 0.5) / H * (m.yN - m.yS));
        for (x = 0; x < W; x++) {
          var k = (y * W + x) * 4, dins = dz[k + 3] > 127, l = r[1] ? r[1](m.oest + (x + 0.5) / W * (m.est - m.oest), lat) : PLA;
          if (!dins) { l = forats ? PLA : PLA + (l - PLA) * 0.6; }
          var R = 22 + 118 * l, G = 30 + 116 * l, B = 46 + 108 * l;
          if (dins && n[k + 3] > 40 && n[k + 2] > n[k] + 40) { var f = n[k] < 100 ? 0.72 : 0.5; R += (62 - R) * f; G += (200 - G) * f; B += (236 - B) * f; }      // blau, neu; blau clar, clapes (com punt.js)
          if (!dins) { R = R * 0.4 + 7; G = G * 0.4 + 12; B = B * 0.4 + 22; }
          o[k] = R; o[k + 1] = G; o[k + 2] = B; o[k + 3] = 255;
        }
      }
      c.putImageData(out, 0, 0);
      c.lineWidth = 3; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.beginPath();
      m.polis.forEach(function (pl) { pl.forEach(function (an) { an.forEach(function (q, i) { c[i ? 'lineTo' : 'moveTo'](px(q[0]), py(q[1])); }); c.closePath(); }); });
      c.stroke();
      return c.canvas.toDataURL('image/jpeg', 0.92);
    });
  }

  // Imatge 1080 × 1350 amb les mateixes xifres; la finestra de compartir i baixar és la de targeta.js
  function carrega(src) { return new Promise(function (ok, ko) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = ko; i.src = src; }); }
  function imatge() {
    var W = 1080, H = 1350, M = 64, F = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    return Promise.all([mapaFet.then(function (u) { return u ? carrega(u) : null; }).catch(function () { return null; }), carrega('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(grafic(952, 380, 25, FOSC)))]).then(function (r) {
      // Sense mapa (la foto d'aquell dia no el té), el gràfic s'endú l'espai
      return r[0] ? r : carrega('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(grafic(952, 660, 25, FOSC))).then(function (g) { return [null, g]; });
    }).then(function (r) {
      var c = document.createElement('canvas'); c.width = W; c.height = H;
      var x = c.getContext('2d'), y = 0;
      x.fillStyle = FOSC.fons; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
      function text(t, X0, Y0, mida, pes, color, max) {
        do { x.font = pes + ' ' + mida + 'px ' + F; mida--; } while (max && mida > 16 && x.measureText(t).width > max);
        x.fillStyle = color; x.fillText(t, X0, Y0); return x.measureText(t).width;
      }
      function linies(t, X0, Y0, mida, pes, color, max, alt) {
        x.font = pes + ' ' + mida + 'px ' + F; x.fillStyle = color; var l = '';
        t.split(' ').forEach(function (p) { if (l && x.measureText(l + ' ' + p).width > max) { x.fillText(l, X0, Y0); Y0 += alt; l = p; } else { l = l ? l + ' ' + p : p; } });
        x.fillText(l, X0, Y0); return Y0 + alt;
      }
      text(X.titol + ' · ' + a0 + '-' + String(a0 + 1).slice(-2), M, 92, 32, 600, '#9ccfff');
      window.TargetaNeu.marca(x, W - M, 92, 28, '#fff', '', true);
      text(nom, M, 152, 56, 800, '#fff', W - 2 * M);
      y = linies(veredicte ? veredicte + '.' : dadaKm, M, 212, 34, 700, '#ffd98a', W - 2 * M, 42);
      if (r[0]) {       // el mapa sencer, sense retallar la zona
        var bw = W - 2 * M, bh = 300, e = Math.min(bw / r[0].naturalWidth, bh / r[0].naturalHeight), iw = r[0].naturalWidth * e, ih = r[0].naturalHeight * e;
        x.imageSmoothingQuality = 'high'; x.drawImage(r[0], M + (bw - iw) / 2, y - 14 + (bh - ih) / 2, iw, ih);
        y += bh + 14;
      }
      var cw = (W - 2 * M - 28) / 2;
      xifres.forEach(function (q, i) {
        var X0 = M + (i % 2) * (cw + 28), Y0 = y + Math.floor(i / 2) * 138;
        x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X0, Y0, cw, 2);
        text(q[0], X0, Y0 + 34, 24, 500, '#b9cdea', cw);
        text(q[1], X0, Y0 + 82, 46, 800, q[3] === 'baix' ? '#ffb85c' : q[3] === 'alt' ? '#6fe3c4' : '#fff', cw);
        text(q[2], X0, Y0 + 114, 23, 400, '#d3e1f5', cw);
      });
      y += 2 * 138 + 6;
      var ample = [[esteT, FOSC.ara, 0], [fw(X.mitj, rang), FOSC.mitj, 1], [X.rang, 'rgba(156,200,255,.4)', 2]], lx = M; x.font = '500 22px ' + F;
      text(X.gE, M, y + 24, 24, 700, '#fff'); lx = M + x.measureText(X.gE).width + 40;
      ample.forEach(function (q) {
        x.fillStyle = q[1]; if (q[2] === 2) { x.fillRect(lx, y + 6, 30, 18); } else if (q[2]) { x.fillRect(lx, y + 14, 12, 3); x.fillRect(lx + 18, y + 14, 12, 3); } else { x.fillRect(lx, y + 13, 30, 6); }
        lx += 40 + text(q[0], lx + 40, y + 24, 22, 500, FOSC.text) + 28;
      });
      var alt = H - 70 - (y + 40); x.drawImage(r[1], M, y + 40, W - 2 * M, Math.min(alt, r[1].naturalHeight * (W - 2 * M) / r[1].naturalWidth));
      text('Sentinel-2 · ' + P.dt(im, true), M, H - 32, 23, 500, '#b9cdea');
      x.textAlign = 'right'; text('laneuenxifres.cat', W - M, H - 32, 25, 700, '#fff');
      return c;
    });
  }
  bC.addEventListener('click', function () {
    var d = { fes: imatge, nom: nom, titol: X.comp, text: X.titol + ' · ' + nom, url: 'https://' + url, fitxer: 'hivern-' + P.slug + '-' + im + '.jpg' };
    if (window.TargetaNeu) { window.TargetaNeu.obre(d); return; }
    bC.disabled = true;
    var sc = document.createElement('script'); sc.src = 'targeta.js?v=34';
    sc.onload = function () { bC.disabled = false; window.TargetaNeu.obre(d); }; sc.onerror = function () { bC.disabled = false; sc.remove(); };
    document.head.appendChild(sc);
  });

  return function () { acabat = true; creixSiCal(); };   // panell.html la crida quan acaba xema()
};
