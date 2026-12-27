/* La neu en xifres · sèrie de Sentinel-2 dia a dia i % respecte a l'habitual
 *
 * L'única còpia d'aquest càlcul al navegador: portada, Clima, Hidrologia, laboratori i panell tècnic. La versió en Python
 * (crònica, targeta, rècords, tuits) és scripts/serie_s2.py; .github/scripts/prova_serie_s2.py comprova que totes dues
 * donen el mateix a cada data i a cada zona. Si canvia una regla aquí, ha de canviar allà.
 *
 * - Temporada: de l'1 de novembre a l'1 de juny (dies 0 a 212). Dia a dia, perquè el de l'última imatge sempre hi sigui.
 * - Un dia compta per a una zona amb un 50 % o menys sense dades: més tapat, l'estimació sota núvols s'infla (auditoria del
 *   21-XII-2026: +14 punts de mitjana amb el 50-90 % tapat). L'última imatge sempre compta: és la xifra d'avui de tot el web.
 * - Entre dues imatges clares es fa una recta, només si són a 15 dies o menys (tres passades). Més enllà, i abans de la
 *   primera imatge, el valor és desconegut (null), mai zero. Calen 3 imatges per tenir sèrie.
 * - Posició entre temporades: 1 + les altres amb més neu aquell mateix dia. Cal que sigui el dia de l'última imatge, 5 temporades
 *   més per comparar, la zona vista almenys a mitges i una mitjana del 5 % de la zona o més (si gairebé mai no hi ha neu, no diu res).
 * - L'habitual és la mitjana de les altres temporades el mateix dia (3 o més). «Normal» és el seu terç central (5 o més).
 * - Si aquella mitjana no arriba a 10 km² (gairebé mai no hi ha neu), «poca»: només es donen els km², sense % ni judici. El
 *   10-V-2018 el Prepirineu tenia 33 km² i sortia «un 1123 % de la mitjana».
 */
(function () {
  var N = 212, MAX_TAPAT = 50, MAX_FORAT = 15, MIN_POSICIO = 5, MIN_MITJANA = 10, DIA = 86400000;

  function dinsTemporada(d) { var m = Number(d.slice(5, 7)), dia = Number(d.slice(8, 10)); return m >= 11 || m <= 5 || (m === 6 && dia === 1); }
  // Es crida desenes de milers de vegades (temporades × dies): es recorda el resultat
  var cau = Object.create(null);
  function temporadaDe(d) {
    if (!(d in cau)) { var a = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); cau[d] = m >= 11 ? a + '-' + (a + 1) : (a - 1) + '-' + a; }
    return cau[d];
  }
  function km2(z) { return z.neu_est_ha == null ? null : z.neu_est_ha / 100; }
  function noNul(x) { return x != null; }

  // darrera: data de l'última imatge de tota la sèrie
  function prouVista(d, zona, darrera) {
    var z = d.zones && d.zones[zona];
    return !!z && (z.pct_sense_dades == null || z.pct_sense_dades <= MAX_TAPAT || d.data === darrera);
  }
  function diaUtil(d, zona, darrera) { return prouVista(d, zona, darrera) && d.zones[zona].neu_est_ha != null; }

  // Valor de cada dia de la temporada t («2026-2027»), o null si hi ha menys de 3 imatges bones.
  // valor(z): què s'interpola (per defecte, km² nevats). darrera: si «dies» no és la sèrie sencera, la data de l'última imatge
  function interpola(dies, zona, t, valor, darrera) {
    valor = valor || km2;
    if (darrera == null) { darrera = dies.length ? dies[dies.length - 1].data : null; }
    var ini = Date.UTC(Number(t.slice(0, 4)), 10, 1), pts = [];
    dies.forEach(function (d) {
      if (temporadaDe(d.data) !== t || !prouVista(d, zona, darrera)) { return; }
      var p = d.data.split('-'), v = valor(d.zones[zona]);
      if (v != null) { pts.push([(Date.UTC(+p[0], +p[1] - 1, +p[2]) - ini) / DIA, v]); }
    });
    if (pts.length < 3) { return null; }
    var out = [], j = 0;
    for (var x = 0; x <= N; x++) {
      while (j < pts.length - 2 && pts[j + 1][0] < x) { j++; }
      var a = pts[j], b = pts[j + 1];
      if (x < pts[0][0] || x > pts[pts.length - 1][0]) { out.push(null); }
      else if (x === a[0]) { out.push(a[1]); }
      else if (x === b[0]) { out.push(b[1]); }
      else if (b[0] - a[0] > MAX_FORAT) { out.push(null); }
      else { out.push(a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])); }
    }
    return out;
  }

  // Terç central de les altres temporades, en % de la mitjana (null amb menys de 5). Amb poques temporades la mitjana en pot quedar
  // fora: s'eixampla fins al 100 %, perquè un any just com la mitjana no surti mai «per sota» ni «per sobre» de l'habitual
  function tercilsPct(vals, mitj) {
    var v = vals.filter(noNul).sort(function (a, b) { return a - b; }), n = v.length - 1;
    return v.length >= 5 && mitj ? [Math.min(100, Math.round(100 * v[Math.round(n / 3)] / mitj)), Math.max(100, Math.round(100 * v[Math.round(2 * n / 3)] / mitj))] : null;
  }
  // Mitjana de les altres temporades el dia k (null amb menys de 3)
  function mitjana(altres, k) {
    var v = altres.map(function (s) { return s[k]; }).filter(noNul);
    return v.length >= 3 ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null;
  }
  // L'últim dia amb valor i amb habitual: {k, valor, mitjana, r: %, poca, terc, vals: les altres temporades aquell dia}, o null.
  // darrer: false si després d'aquell dia hi ha valors més nous sense prou temporades per comparar
  function compara(meva, altres) {
    var darrer = true;
    for (var k = (meva || []).length - 1; k >= 0; k--) {
      var mj = meva[k] == null ? null : mitjana(altres, k);
      if (mj) {
        var vals = altres.map(function (s) { return s[k]; }).filter(noNul);
        return { k: k, valor: meva[k], mitjana: mj, r: Math.round(100 * meva[k] / mj), poca: mj < MIN_MITJANA, terc: tercilsPct(vals, mj), vals: vals, darrer: darrer };
      }
      if (meva[k] != null) { darrer = false; }
    }
    return null;
  }
  // Lloc de la temporada en curs entre les que es poden comparar el mateix dia (1 = la que té més neu): {lloc, de}, o null.
  // c: el resultat de compara()
  function posicio(dies, zona, c) {
    if (!c || !c.darrer || c.vals.length < MIN_POSICIO) { return null; }
    var ult = null, max = null;
    dies.forEach(function (d) {
      var z = d.zones && d.zones[zona]; if (!z || z.neu_est_ha == null) { return; }
      ult = z; if (z.pct_nevat >= 20 && (!max || z.pct_nevat > max.pct_nevat)) { max = z; }
    });
    if (!ult || ult.pct_sense_dades > MAX_TAPAT) { return null; }
    var area = max ? max.neu_est_ha / max.pct_nevat : null;   // km², deduïda del dia més nevat
    if (area && c.mitjana < 0.05 * area) { return null; }
    return { lloc: 1 + c.vals.filter(function (x) { return x > c.valor; }).length, de: c.vals.length + 1 };
  }
  // Temporades de la sèrie, sense la t, en ordre
  function altresTemporades(dies, t) {
    var anys = [];
    dies.forEach(function (d) { var x = temporadaDe(d.data); if (x !== t && anys.indexOf(x) < 0) { anys.push(x); } });
    return anys.sort();
  }
  // compara() de la temporada t d'una zona, amb rang («2017–2026») i posicio
  function habitual(dies, zona, t) {
    var anys = altresTemporades(dies, t);
    var c = compara(interpola(dies, zona, t), anys.map(function (a) { return interpola(dies, zona, a); }).filter(Boolean));
    if (c) { c.rang = anys[0].slice(0, 4) + '–' + anys[anys.length - 1].slice(-4); c.posicio = posicio(dies, zona, c); }
    return c;
  }
  // Dins del terç central de les altres temporades, sempre «normal». Fora, «molt» si a més és el 50 % o menys (150 % o més) de la mitjana.
  // La mateixa regla que scripts/serie_s2.py (judici). Sense prou temporades, el terç és 85–115 %.
  function judici(r, terc) {
    var lo = terc ? terc[0] : 85, hi = terc ? terc[1] : 115;
    return r < lo ? (r <= 50 ? 'molt_menys' : 'menys') : r > hi ? (r >= 150 ? 'molt_mes' : 'mes') : 'normal';
  }

  window.neuS2 = { N: N, MAX_TAPAT: MAX_TAPAT, MIN_MITJANA: MIN_MITJANA, dinsTemporada: dinsTemporada, temporadaDe: temporadaDe, diaUtil: diaUtil, interpola: interpola,
    tercilsPct: tercilsPct, mitjana: mitjana, compara: compara, posicio: posicio, altresTemporades: altresTemporades, habitual: habitual, judici: judici };
})();
