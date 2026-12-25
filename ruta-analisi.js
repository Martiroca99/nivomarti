// Planifica la sortida: anàlisi de la ruta (funcions pures, sense DOM ni xarxa).
// Navegador: window.RutaAnalisi · Node: require('./ruta-analisi.js')
// Entrada comuna: m = mostres de ruta.js (cada ~25 m): {d, alt, pend, or, pmax, omax, neu}
//   d en m des de l'inici (cada mostra pesa la meitat del pas a banda i banda), alt en m (null si no n'hi ha), pend/or = pendent (°) i orientació (0 = N, cap on
//   mira el vessant) del terreny a la traça, pmax/omax = el màxim a ~60 m, neu = 'neu'|'clapes'|'sense'|'nuvol'|'fora'.
// Res d'aquí valora el perill d'allaus: per al perill, el BPA de l'ICGC (bpa.icgc.cat).
(function (arrel, fabrica) {
  var M = fabrica();
  if (typeof module === 'object' && module.exports) { module.exports = M; } else { arrel.RutaAnalisi = M; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ORIENT = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

  // ======================= DESNIVELL =======================
  // Mètode triat (validat amb les 20 rutes de dades/rutes/rutes.json contra un segon relleu independent,
  // EU-DEM de les teselles Terrarium de Tilezen, i contra el desnivell net de les 11 rutes de pujada pura):
  //   1) mitjana mòbil de 5 mostres (±50 m) sobre l'altitud GLO-30 remostrejada cada 25 m;
  //   2) histèresi: un canvi de sentit només compta quan la sèrie s'allunya LLINDAR m de l'últim extrem.
  // El soroll vertical del GLO-30 (LE90 < 4 m segons el Product Handbook de Copernicus DEM, i més en
  // vessants drets i bosc perquè és un model de superfície) fa que sumar tots els dz positius infli el desnivell.
  // Llindar 5 m: a les 11 rutes de pujada pura l'excés sobre el desnivell net baixa de +5,4 m (mitjana mòbil
  // sola) a +3,1 m de mitjana i el màxim de 19 a 15 m; amb 10 m baixaria a +0,7 m però s'empassaria
  // contrapendents reals de fins a 10 m, i la diferència entre relleus (GLO-30 vs EU-DEM, ~30 m) ja és més gran.
  var LLINDAR = 5;

  function mitjanaMobil(alts, mig) {
    var out = new Array(alts.length);
    for (var i = 0; i < alts.length; i++) {
      var s = 0, n = 0;
      for (var k = Math.max(0, i - mig); k <= Math.min(alts.length - 1, i + mig); k++) { if (alts[k] != null) { s += alts[k]; n++; } }
      out[i] = n ? s / n : null;
    }
    return out;
  }
  // Suma de pujades i baixades amb histèresi (llindar en m). Torna també, per a cada mostra, el sentit del
  // tram on cau (+1 puja, -1 baixa, 0 pla o sense dades) per repartir la distància entre pujada i baixada.
  function histeresi(serie, llindar) {
    var puja = 0, baixa = 0, ref = null, iref = -1, sentit = 0, sent = new Array(serie.length), ext = [];
    for (var i = 0; i < serie.length; i++) {
      sent[i] = 0;
      var z = serie[i]; if (z == null) { continue; }
      if (ref == null) { ref = z; iref = i; continue; }
      if (sentit >= 0 && z > ref) { if (sentit === 0 && z - ref < llindar) { continue; } if (sentit === 0) { sentit = 1; ext.push(iref); } puja += z - ref; ref = z; iref = i; }
      else if (sentit <= 0 && z < ref) { if (sentit === 0 && ref - z < llindar) { continue; } if (sentit === 0) { sentit = -1; ext.push(iref); } baixa += ref - z; ref = z; iref = i; }
      else if (sentit === 1 && ref - z >= llindar) { ext.push(iref); sentit = -1; baixa += ref - z; ref = z; iref = i; }
      else if (sentit === -1 && z - ref >= llindar) { ext.push(iref); sentit = 1; puja += z - ref; ref = z; iref = i; }
    }
    if (iref >= 0) { ext.push(iref); }
    // sentit per mostra: entre extrems consecutius
    for (var e = 0; e + 1 < ext.length; e++) {
      var a = ext[e], b = ext[e + 1], s2 = serie[b] > serie[a] ? 1 : serie[b] < serie[a] ? -1 : 0;
      for (var j = a + 1; j <= b; j++) { sent[j] = s2; }
    }
    return { puja: puja, baixa: baixa, sentit: sent, extrems: ext };
  }
  // metode: 'mitjana5+histeresi' (per defecte), 'mitjana5' (l'antic de ruta.js), 'histeresi', 'cru'
  function desnivell(alts, opc) {
    opc = opc || {};
    var met = opc.metode || 'mitjana5+histeresi', ll = opc.llindar == null ? LLINDAR : opc.llindar;
    var serie = met.indexOf('mitjana5') === 0 ? mitjanaMobil(alts, 2) : alts.slice();
    var h = histeresi(serie, met.indexOf('histeresi') >= 0 ? ll : 0);
    return { puja: h.puja, baixa: h.baixa, sentit: h.sentit, extrems: h.extrems, serie: serie, metode: met, llindar: met.indexOf('histeresi') >= 0 ? ll : 0 };
  }

  // ======================= TEMPS =======================
  // Esquí de muntanya — mètode Munter (Werner Munter): unitats = km + 100 m de desnivell;
  //   pujada 4 unitats/h, baixada amb esquís 10 unitats/h (a peu baixant, 6).
  //   Fonts: Backcountry Access, «How to Calculate Your Backcountry Touring Time…»; Blackbird Mountain Guides,
  //   «Trip Planning: Ski Tour Basics» (atribueix el mètode a W. Munter).
  // A peu — regla del DAV, la de DIN 33466 (senyalització de camins): 300 m/h pujant, 500 m/h baixant, 4 km/h
  //   en horitzontal; es calcula el temps vertical i l'horitzontal i se suma el gran + la meitat del petit.
  //   Fonts: DAV, «So planst du deine Bergwanderung» (alpenverein.de); Bergfreunde, «Gehzeit berechnen» (DIN 33466).
  // Segona regla per a l'interval amb esquís: 300 m/h o 4 km/h pujant (com la del DAV) i la baixada un terç de
  //   la pujada (Bergwelten, «Wie plane ich die perfekte Skitour?»).
  // Totes són temps de marxa SENSE pauses, per a un grup entrenat amb bona traça: la neu, el desglaç, la
  //   foscor o el grup ho poden allargar molt.
  var METODES = {
    munter: { nom: 'Mètode Munter', puja: 4, baixa: 10, baixaPeu: 6 },
    din: { nom: 'Regla DIN 33466 (DAV)', vPuja: 300, vBaixa: 500, kmh: 4 },
    terc: { nom: 'Regla 300\u00a0m/h i baixada en un terç' }
  };
  // ritme: multiplica les velocitats de referència (1 = la de la font; 0,8 = un 20 % més lent). Les fonts
  // recomanen calibrar-les amb el ritme propi (DAV: «oder deinen eigenen Durchschnitt»; Blackbird: «calibrate»).
  function munter(kmP, puja, kmB, baixa, peu, ritme) {
    var k = ritme || 1;
    var up = (kmP + puja / 100) / (METODES.munter.puja * k), dn = (kmB + baixa / 100) / ((peu ? METODES.munter.baixaPeu : METODES.munter.baixa) * k);
    return { pujada: up, baixada: dn };
  }
  function din(kmP, puja, kmB, baixa, ritme) {
    var k = ritme || 1;
    function comb(v, h) { return Math.max(v, h) + Math.min(v, h) / 2; }
    return { pujada: comb(puja / (METODES.din.vPuja * k), kmP / (METODES.din.kmh * k)), baixada: comb(baixa / (METODES.din.vBaixa * k), kmB / (METODES.din.kmh * k)) };
  }
  // Distància (m) en pujada (o pla) i en baixada segons el sentit de cada mostra
  function repartiment(m, sentit) {
    var kmP = 0, kmB = 0;
    for (var i = 1; i < m.length; i++) { var dd = m[i].d - m[i - 1].d; if (sentit[i] < 0) { kmB += dd; } else { kmP += dd; } }
    return { kmP: kmP / 1000, kmB: kmB / 1000 };
  }
  // opc.mode 'esqui' (per defecte) | 'peu'; opc.tornada: true = anada i tornada pel mateix camí; opc.ritme (1)
  // L'interval va del mètode principal a l'alternatiu (dues regles publicades): NO recull la variació entre
  // persones, que és molt més gran; per això es mostra «sense pauses» i amb el nom del mètode.
  function temps(m, opc) {
    opc = opc || {};
    var peu = opc.mode === 'peu', dn = opc.desn || desnivell(m.map(function (p) { return p.alt; }));
    var r = repartiment(m, dn.sentit), kmP = r.kmP, kmB = r.kmB, puja = dn.puja, baixa = dn.baixa;
    if (opc.tornada) { kmP = kmB = r.kmP + r.kmB; puja = baixa = dn.puja + dn.baixa; }
    var a, b, nomA, nomB;
    if (peu) {
      a = din(kmP, puja, kmB, baixa, opc.ritme); nomA = METODES.din.nom;
      b = munter(kmP, puja, kmB, baixa, true, opc.ritme); nomB = METODES.munter.nom;
    } else {
      a = munter(kmP, puja, kmB, baixa, false, opc.ritme); nomA = METODES.munter.nom;
      // regla del terç: la baixada és un terç del que costaria pujar aquell mateix tros
      var p = din(kmP, puja, 0, 0, opc.ritme).pujada;
      b = { pujada: p, baixada: (opc.tornada ? p : din(kmB, baixa, 0, 0, opc.ritme).pujada) / 3 }; nomB = METODES.terc.nom;
    }
    var tA = a.pujada + a.baixada, tB = b.pujada + b.baixada;
    return {
      metode: nomA, pujada: a.pujada, baixada: a.baixada, total: tA,
      interval: [Math.min(tA, tB), Math.max(tA, tB)], alternativa: { metode: nomB, total: tB },
      kmPujada: kmP, kmBaixada: kmB, puja: puja, baixa: baixa, sensePauses: true
    };
  }
  // 3,25 h -> «3 h 15 min» (arrodonit a 5 min; a 15 min a partir de 3 h: no té sentit més precisió)
  function formataHores(h) {
    if (h == null || !isFinite(h)) { return '–'; }
    var pas = h >= 3 ? 15 : 5, min = Math.round(h * 60 / pas) * pas, hh = Math.floor(min / 60), mm = min % 60;
    if (!hh) { return Math.max(pas, mm) + '\u00a0min'; }
    return hh + '\u00a0h' + (mm ? '\u00a0' + (mm < 10 ? '0' : '') + mm + '\u00a0min' : '');
  }

  // ======================= ORIENTACIONS =======================
  function sector(o) { return o == null ? null : ORIENT[Math.round(o / 45) % 8]; }
  // Orientació dominant (mitjana circular ponderada) i com de concentrada és (0 dispers – 1 tot igual)
  function orientacioDominant(llista) {   // [[o, pes], ...]
    var sx = 0, sy = 0, w = 0;
    llista.forEach(function (q) { if (q[0] == null) { return; } var r = q[0] * Math.PI / 180; sx += Math.sin(r) * q[1]; sy += Math.cos(r) * q[1]; w += q[1]; });
    if (!w) { return null; }
    var o = (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360;
    return { o: o, sector: sector(o), concentracio: Math.sqrt(sx * sx + sy * sy) / w };
  }

  // Pes de cada mostra = la meitat del pas a banda i banda (la mateixa convenció que les franges del perfil)
  function pesos(m) {
    return m.map(function (p, i) {
      var a = i > 0 ? (m[i - 1].d + p.d) / 2 : p.d, b = i < m.length - 1 ? (p.d + m[i + 1].d) / 2 : p.d;
      return b - a;
    });
  }

  // ======================= HISTOGRAMA I ROSA =======================
  var FRANGES = [0, 20, 25, 30, 35, 40, 90];
  // camp 'pend' (terreny sota la traça, per defecte) o 'pmax' (el més dret a ~60 m)
  function histogramaPendents(m, opc) {
    opc = opc || {};
    var camp = opc.camp || 'pend', w = pesos(m), f = FRANGES.slice(0, -1).map(function (a, k) { return { des: a, fins: FRANGES[k + 1] === 90 ? null : FRANGES[k + 1], m: 0 }; }), sense = 0, tot = 0;
    m.forEach(function (p, i) {
      tot += w[i];
      var v = p[camp]; if (v == null) { sense += w[i]; return; }
      for (var k = f.length - 1; k >= 0; k--) { if (v >= f[k].des) { f[k].m += w[i]; break; } }
    });
    f.forEach(function (q) { q.km = q.m / 1000; q.frac = tot ? q.m / tot : 0; delete q.m; });
    return { franges: f, senseDades: sense / 1000, total: tot / 1000, camp: camp };
  }
  // Km de ruta per sector d'orientació, només on el terreny fa >= llindar graus
  function rosaOrientacions(m, opc) {
    opc = opc || {};
    var ll = opc.llindar == null ? 30 : opc.llindar, cp = opc.camp || 'pend', co = cp === 'pmax' ? 'omax' : 'or', w = pesos(m), s = {}, tot = 0;
    ORIENT.forEach(function (o) { s[o] = 0; });
    m.forEach(function (p, i) { if (p[cp] != null && p[cp] >= ll && p[co] != null) { s[sector(p[co])] += w[i]; tot += w[i]; } });
    return { llindar: ll, camp: cp, total: tot / 1000, sectors: ORIENT.map(function (o) { return { o: o, km: s[o] / 1000, frac: tot ? s[o] / tot : 0 }; }) };
  }

  // ======================= ROADBOOK =======================
  // Talls: opc.talls = distàncies (m) dels punts de control (p. ex. els clics del dibuix o els punts de pas);
  // si no n'hi ha, es talla als canvis de sentit importants del perfil (cims i colls amb >= opc.prominencia m,
  // 50 per defecte) i als trams més llargs de opc.maxTram m (2.000 per defecte), allà on canvia la neu si es pot.
  function tallsAutomatics(m, dn, opc) {
    var prom = opc.prominencia == null ? 50 : opc.prominencia, max = opc.maxTram || 2000;
    var h = histeresi(dn.serie, prom), t = h.extrems.slice(1, -1).map(function (i) { return m[i].d; });
    var tots = [0].concat(t, [m[m.length - 1].d]), out = [];
    for (var k = 0; k + 1 < tots.length; k++) {
      var a = tots[k], b = tots[k + 1], n = Math.ceil((b - a) / max);
      for (var j = 1; j < n; j++) { out.push(a + (b - a) * j / n); }
      if (k + 1 < tots.length - 1) { out.push(b); }
    }
    return out.sort(function (x, y) { return x - y; });
  }
  function roadbook(m, opc) {
    opc = opc || {};
    if (m.length < 2) { return []; }
    var dn = opc.desn || desnivell(m.map(function (p) { return p.alt; })), w = pesos(m), dTot = m[m.length - 1].d;
    var talls = (opc.talls && opc.talls.length ? opc.talls : tallsAutomatics(m, dn, opc)).filter(function (d) { return d > 25 && d < dTot - 25; });
    // índex de mostra més proper a cada tall
    var idx = [0], j = 0;
    talls.forEach(function (d) { while (j < m.length - 1 && Math.abs(m[j + 1].d - d) <= Math.abs(m[j].d - d)) { j++; } if (j > idx[idx.length - 1]) { idx.push(j); } });
    if (idx[idx.length - 1] !== m.length - 1) { idx.push(m.length - 1); }
    var out = [];
    for (var k = 0; k + 1 < idx.length; k++) {
      var i0 = idx[k], i1 = idx[k + 1], ors = [], neu = {}, pm = 0, pmx = null, pmaxT = null, wsum = 0, kmP = 0, kmB = 0;
      // desnivell del tram: la mateixa sèrie suavitzada i la mateixa histèresi que el total (la suma dels trams
      // pot diferir del total en menys d'un llindar per tall)
      var sub = histeresi(dn.serie.slice(i0, i1 + 1), dn.llindar), puja = sub.puja, baixa = sub.baixa;
      for (var i = i0; i <= i1; i++) {
        var pes = (i === i0 || i === i1) ? w[i] / 2 : w[i];
        if (m[i].pend != null) { pm += m[i].pend * pes; wsum += pes; if (pmx == null || m[i].pend > pmx) { pmx = m[i].pend; } }
        if (m[i].pmax != null && (pmaxT == null || m[i].pmax > pmaxT)) { pmaxT = m[i].pmax; }
        if (m[i].pend != null && m[i].pend >= 10) { ors.push([m[i].or, pes]); }   // en pla l'orientació no vol dir res
        if (m[i].neu) { neu[m[i].neu] = (neu[m[i].neu] || 0) + pes; }
        if (i > i0) { var dd = m[i].d - m[i - 1].d; if (sub.sentit[i - i0] < 0) { kmB += dd; } else { kmP += dd; } }
      }
      var dist = m[i1].d - m[i0].d, od = orientacioDominant(ors);
      var nPred = Object.keys(neu).sort(function (a, b) { return neu[b] - neu[a]; })[0] || null;
      var tm = opc.mode === 'peu' ? din(kmP / 1000, puja, kmB / 1000, baixa, opc.ritme) : munter(kmP / 1000, puja, kmB / 1000, baixa, false, opc.ritme);
      out.push({
        i0: i0, i1: i1, d0: Math.round(m[i0].d), d1: Math.round(m[i1].d), dist: Math.round(dist),
        alt0: m[i0].alt, alt1: m[i1].alt, puja: puja, baixa: baixa,
        inclinacio: dist ? (puja + baixa) / dist * 100 : 0,          // % mitjà de la traça (desnivell / distància)
        pendMitja: wsum ? pm / wsum : null, pendMax: pmx,            // ° del terreny sota la traça (relleu de 30 m)
        pendMaxTocar: pmaxT,                                         // ° més dret a ~60 m
        orientacio: od && od.concentracio >= 0.5 ? od.sector : (od ? 'variable' : null), concentracio: od ? od.concentracio : null,
        temps: tm.pujada + tm.baixada,
        neu: nPred, neuFrac: nPred ? neu[nPred] / Object.keys(neu).reduce(function (a, b) { return a + neu[b]; }, 0) : null
      });
    }
    return out;
  }

  // ======================= TOT JUNT =======================
  function analisi(m, opc) {
    opc = opc || {};
    var dn = desnivell(m.map(function (p) { return p.alt; }), opc);
    var o2 = { desn: dn, mode: opc.mode, tornada: opc.tornada, talls: opc.talls, ritme: opc.ritme };
    return {
      desnivell: { puja: dn.puja, baixa: dn.baixa, metode: dn.metode, llindar: dn.llindar },
      temps: temps(m, o2), roadbook: roadbook(m, o2),
      pendents: histogramaPendents(m), rosa: rosaOrientacions(m)
    };
  }

  return {
    LLINDAR: LLINDAR, FRANGES: FRANGES, ORIENT: ORIENT, METODES: METODES,
    mitjanaMobil: mitjanaMobil, histeresi: histeresi, desnivell: desnivell,
    munter: munter, din: din, temps: temps, formataHores: formataHores,
    sector: sector, orientacioDominant: orientacioDominant, pesos: pesos,
    histogramaPendents: histogramaPendents, rosaOrientacions: rosaOrientacions,
    tallsAutomatics: tallsAutomatics, roadbook: roadbook, analisi: analisi
  };
});
