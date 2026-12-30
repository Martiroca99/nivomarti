// Importa i exporta traces per al planificador «Planifica la sortida» (muntanya.html#ruta).
// Llegeix GPX 1.0/1.1 (Strava, Wikiloc, Komoot, Garmin Connect, Suunto, Polar, Locus, OruxMaps, CalTopo...), KML, KMZ,
// TCX, GeoJSON i FIT (també .gz i .zip amb un d'aquests a dins) i torna sempre {nom, punts:[{lat,lon,ele?,t?}], font, ...}.
// Sense dependències ni DOM (té el seu lector d'XML): funciona igual a la pàgina, en un Web Worker i a Node (proves).
//  - Neteja: fora punts no vàlids o (0,0), duplicats seguits i salts de més de 2 km entre punts seguits (SALT_M, de l'encàrrec);
//    amb més de 20.000 punts, Douglas–Peucker a 5 m (Douglas i Peucker 1973, doi:10.3138/FM57-6770-U75U-7727).
//  - Anada i tornada / circular / lineal: heurística pròpia (BETA), validada només amb fitxers de prova.
//  - Un enllaç de Strava/Wikiloc/Komoot/Garmin/Suunto no es pot baixar des del navegador (CORS i condicions d'ús):
//    instruccions() torna com exportar-ne el GPX (passos comprovats a les pàgines d'ajuda de cada servei, desembre 2026).
//  - Exporta: GPX net (trk + rte amb els punts de control), GeoJSON i enllaç curt amb «encoded polyline» (Google).
// t = mil·lisegons des de 1970 (UTC). ele = metres. Els textos són en català; i18n/*.json els tradueix (claus = text català).
(function (root) {
  'use strict';
  var SALT_M = 2000;          // salt absurd entre dos punts seguits (encàrrec del planificador)
  var MAX_PUNTS = 20000;      // a partir d'aquí se simplifica
  var DP_M = 5;               // tolerància de Douglas–Peucker
  var DUP_M = 0.5;            // dos punts seguits a menys de 0,5 m = el mateix punt
  var DENS_M = 200;           // el filtre de salts només s'aplica a traces denses (pas mitjà < 200 m): una ruta de pocs punts pot tenir trams llargs
  var MIDA_MAX = 60 * 1024 * 1024;

  // =================== utilitats ===================
  function err(msg) { var e = new Error(msg); e.importa = true; return e; }
  function dist(a, b) {
    var R = 6371008.8, f1 = a.lat * Math.PI / 180, f2 = b.lat * Math.PI / 180, df = f2 - f1, dl = (b.lon - a.lon) * Math.PI / 180;
    var h = Math.sin(df / 2) * Math.sin(df / 2) + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function llargada(l) { var s = 0; for (var i = 1; i < l.length; i++) { s += dist(l[i - 1], l[i]); } return s; }
  function nf(x, d) { return Number(x).toLocaleString('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function km(m) { return nf(m / 1000, 1); }
  function num(s) { if (s == null) { return NaN; } s = String(s).trim(); return s === '' ? NaN : Number(s); }
  function temps(s) { if (!s) { return undefined; } var t = Date.parse(String(s).trim()); return isFinite(t) ? t : undefined; }
  function punt(lat, lon, ele, t) {
    var p = { lat: lat, lon: lon };
    if (isFinite(ele) && ele > -500 && ele < 9000) { p.ele = ele; }
    if (isFinite(t)) { p.t = t; }
    return p;
  }

  // =================== lector d'XML mínim (sense DOM, per al Worker i Node) ===================
  // Node: {n: nom local en minúscules, a: {atributs (nom local en minúscules)}, k: [fills], x: text}
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  function desEnt(s) {
    if (s.indexOf('&') < 0) { return s; }
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (m, e) {
      if (e[0] === '#') { var c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(c); } catch (x) { return m; } }
      return ENT[e] != null ? ENT[e] : m;
    });
  }
  function local(n) { var i = n.indexOf(':'); return (i >= 0 ? n.slice(i + 1) : n).toLowerCase(); }
  var RE_ATR = /([^\s=\/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  function llegeixXml(s) {
    var doc = { n: '#doc', a: {}, k: [], x: '' }, pila = [doc], cur = doc, i = 0, L = s.length, e;
    while (i < L) {
      var lt = s.indexOf('<', i);
      if (lt < 0) { lt = L; }
      if (lt > i && cur !== doc) { var tx = s.slice(i, lt); if (/\S/.test(tx)) { cur.x += desEnt(tx); } }
      if (lt >= L) { break; }
      var c = s.charCodeAt(lt + 1);
      if (c === 33) {                                    // <!-- -->, <![CDATA[ ]]>, <!DOCTYPE>
        if (s.substr(lt + 2, 2) === '--') { e = s.indexOf('-->', lt + 4); i = e < 0 ? L : e + 3; continue; }
        if (s.substr(lt + 2, 7) === '[CDATA[') { e = s.indexOf(']]>', lt + 9); cur.x += s.slice(lt + 9, e < 0 ? L : e); i = e < 0 ? L : e + 3; continue; }
        var br = s.indexOf('[', lt), gt0 = s.indexOf('>', lt);
        if (br >= 0 && br < gt0) { e = s.indexOf(']>', br); i = e < 0 ? L : e + 2; } else { i = gt0 < 0 ? L : gt0 + 1; }
        continue;
      }
      if (c === 63) { e = s.indexOf('?>', lt + 2); i = e < 0 ? L : e + 2; continue; }
      // final de l'etiqueta, respectant les cometes dels atributs
      var j = lt + 1, q = 0;
      for (; j < L; j++) { var ch = s.charCodeAt(j); if (q) { if (ch === q) { q = 0; } } else if (ch === 34 || ch === 39) { q = ch; } else if (ch === 62) { break; } }
      if (j >= L) { break; }                              // etiqueta tallada (fitxer truncat): ens quedem amb el que hi ha
      var dins = s.slice(lt + 1, j);
      i = j + 1;
      if (c === 47) {                                    // </nom>
        var nt = local(dins.slice(1).trim());
        for (var k = pila.length - 1; k > 0; k--) { if (pila[k].n === nt) { pila.length = k; cur = pila[k - 1]; break; } }
        continue;
      }
      var buit = dins.charCodeAt(dins.length - 1) === 47;
      if (buit) { dins = dins.slice(0, -1); }
      var m = /^[^\s\/>]+/.exec(dins);
      if (!m) { continue; }
      var nd = { n: local(m[0]), a: {}, k: [], x: '' }, r;
      RE_ATR.lastIndex = m[0].length;
      while ((r = RE_ATR.exec(dins))) { nd.a[local(r[1])] = desEnt(r[2] != null ? r[2] : r[3]); }
      cur.k.push(nd);
      if (!buit) { pila.push(nd); cur = nd; }
    }
    if (!doc.k.length) { throw err('El fitxer no és un XML vàlid.'); }
    return doc.k[0];
  }
  function fills(n, nom) { var o = []; for (var i = 0; i < n.k.length; i++) { if (n.k[i].n === nom) { o.push(n.k[i]); } } return o; }
  function fill(n, nom) { for (var i = 0; i < n.k.length; i++) { if (n.k[i].n === nom) { return n.k[i]; } } return null; }
  function desc(n, nom, o) { o = o || []; for (var i = 0; i < n.k.length; i++) { if (n.k[i].n === nom) { o.push(n.k[i]); } else { desc(n.k[i], nom, o); } } return o; }
  function desc1(n, nom) { for (var i = 0; i < n.k.length; i++) { if (n.k[i].n === nom) { return n.k[i]; } var r = desc1(n.k[i], nom); if (r) { return r; } } return null; }
  function text(n) { if (!n) { return ''; } var s = n.x; for (var i = 0; i < n.k.length; i++) { s += text(n.k[i]); } return s.trim(); }
  function textFill(n, nom) { return n ? text(fill(n, nom)) : ''; }

  // =================== GPX ===================
  var APPS = [[/strava/i, 'Strava'], [/wikiloc/i, 'Wikiloc'], [/komoot/i, 'Komoot'], [/garmin|basecamp|etrex|edge|fenix|forerunner/i, 'Garmin'],
    [/suunto|movescount|sports-?tracker/i, 'Suunto'], [/polar/i, 'Polar'], [/locus/i, 'Locus Map'], [/orux/i, 'OruxMaps'], [/caltopo|sartopo/i, 'CalTopo'],
    [/alltrails/i, 'AllTrails'], [/outdooractive/i, 'Outdooractive'], [/coros/i, 'COROS'], [/wahoo/i, 'Wahoo'], [/osmand/i, 'OsmAnd'],
    [/gaia/i, 'Gaia GPS'], [/ridewithgps/i, 'Ride with GPS'], [/gpsbabel/i, 'GPSBabel'], [/mapy\.(cz|com)/i, 'Mapy.com'], [/icgc|instamaps/i, 'ICGC']];
  function app(creador) { for (var i = 0; i < APPS.length; i++) { if (APPS[i][0].test(creador || '')) { return APPS[i][1]; } } return null; }
  function ptGpx(n) {
    return punt(num(n.a.lat), num(n.a.lon), num(textFill(n, 'ele')), temps(textFill(n, 'time')));
  }
  function gpx(doc) {
    var trossos = [], tipus = 'trk';
    var trks = desc(doc, 'trk');
    // El «GPX amb la neu» del web (gpx-neu.js) porta la ruta sencera i, a part, els trams de neu i de 30°: només val la primera
    if (/^La neu en xifres/.test(doc.a.creator || '')) { trks = trks.slice(0, 1); }
    trks.forEach(function (t) {
      var segs = fills(t, 'trkseg');
      if (!segs.length) { segs = [t]; }                    // GPX mal format: trkpt directament dins de trk
      var nt = textFill(t, 'name');
      segs.forEach(function (s) { var l = desc(s, 'trkpt').map(ptGpx); if (l.length) { l.nom = nt; trossos.push(l); } });
    });
    if (!trossos.length) {
      tipus = 'rte';
      desc(doc, 'rte').forEach(function (r) {
        var l = [];
        fills(r, 'rtept').forEach(function (p) {
          l.push(ptGpx(p));
          // Garmin (BaseCamp, Connect): els punts de forma de la ruta van a <extensions><gpxx:RoutePointExtension><gpxx:rpt>
          desc(p, 'rpt').forEach(function (q) { l.push(punt(num(q.a.lat), num(q.a.lon))); });
        });
        if (l.length) { l.nom = textFill(r, 'name'); trossos.push(l); }
      });
    }
    if (!trossos.length) { tipus = 'wpt'; var w = fills(doc, 'wpt').map(ptGpx); if (w.length) { trossos.push(w); } }
    var meta = fill(doc, 'metadata');
    // el nom del track sol ser més net que el de les metadades («Suunto app», «Wikiloc - ...»); acaba() tria el del tros que es queda
    var nom = textFill(meta, 'name') || textFill(doc, 'name');
    var enl = desc1(meta || doc, 'link');
    return { nom: nom, trossos: trossos, tipus: tipus, app: app((doc.a.creator || '') + ' ' + text(desc1(meta || doc, 'author')) + ' ' + (enl ? enl.a.href || '' : '')) };
  }

  // =================== KML ===================
  function coordsKml(s) {
    var o = [], v = String(s).trim().split(/\s+/);
    for (var i = 0; i < v.length; i++) { if (!v[i]) { continue; } var c = v[i].split(','); o.push(punt(num(c[1]), num(c[0]), num(c[2]))); }
    return o;
  }
  function kml(doc) {
    var trossos = [], punts = [];
    desc(doc, 'placemark').forEach(function (pm) {
      var npm = textFill(pm, 'name'), n0 = trossos.length;
      // gx:Track (i gx:MultiTrack): <when> i <gx:coord>lon lat ele</gx:coord> en paral·lel
      desc(pm, 'track').forEach(function (tr) {
        var w = fills(tr, 'when'), c = fills(tr, 'coord'), l = [];
        c.forEach(function (cc, i) { var v = text(cc).split(/\s+/); l.push(punt(num(v[1]), num(v[0]), num(v[2]), w[i] ? temps(text(w[i])) : undefined)); });
        if (l.length) { trossos.push(l); }
      });
      desc(pm, 'linestring').forEach(function (ls) {
        var l = coordsKml(text(fill(ls, 'coordinates'))); if (l.length) { trossos.push(l); }
      });
      desc(pm, 'point').forEach(function (p) { punts = punts.concat(coordsKml(text(fill(p, 'coordinates')))); });
      for (var i = n0; i < trossos.length; i++) { trossos[i].nom = npm; }
    });
    var tipus = 'trk';
    if (!trossos.length && punts.length) { tipus = 'wpt'; trossos.push(punts); }
    var d = desc1(doc, 'document') || desc1(doc, 'folder') || doc;
    var nom = textFill(d, 'name') || textFill(desc1(doc, 'placemark'), 'name');
    var autor = text(desc1(doc, 'author'));
    return { nom: nom, trossos: trossos, tipus: tipus, app: app(autor) };
  }

  // =================== TCX ===================
  function tcx(doc) {
    var trossos = [];
    desc(doc, 'track').forEach(function (tr) {
      var l = [];
      fills(tr, 'trackpoint').forEach(function (tp) {
        var pos = fill(tp, 'position'); if (!pos) { return; }   // punts sense GPS (cinta, pèrdua de senyal)
        l.push(punt(num(textFill(pos, 'latitudedegrees')), num(textFill(pos, 'longitudedegrees')), num(textFill(tp, 'altitudemeters')), temps(textFill(tp, 'time'))));
      });
      if (l.length) { trossos.push(l); }
    });
    var tipus = 'trk';
    if (!trossos.length) {     // curs amb només CoursePoints
      var cp = desc(doc, 'coursepoint').map(function (c) { var p = fill(c, 'position'); return p ? punt(num(textFill(p, 'latitudedegrees')), num(textFill(p, 'longitudedegrees'))) : null; }).filter(Boolean);
      if (cp.length) { tipus = 'wpt'; trossos.push(cp); }
    }
    var curs = desc1(doc, 'course'), act = desc1(doc, 'activity');
    var nom = textFill(curs, 'name') || textFill(act, 'notes');   // «Other 2026-01-01T…» no és cap nom: llavors val el del fitxer
    return { nom: nom.trim(), trossos: trossos, tipus: tipus, app: app(text(desc1(doc, 'creator')) + ' ' + text(desc1(doc, 'author'))) || 'Garmin' };
  }

  // =================== GeoJSON ===================
  function geojson(text0) {
    var g;
    try { g = JSON.parse(text0); } catch (e) { throw err('El fitxer GeoJSON no es pot llegir (JSON mal format).'); }
    var trossos = [], punts = [], nom = '';
    function txt(v) { return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; }   // un nom que és un objecte ({ca: …}) sortiria com a «[object Object]»
    function cp(c, t) { return c && c.length >= 2 ? punt(num(c[1]), num(c[0]), num(c[2]), t != null ? (typeof t === 'number' ? t : temps(t)) : undefined) : null; }
    function linia(cs, tt) { var l = []; (cs || []).forEach(function (c, i) { var p = cp(c, tt && tt[i]); if (p) { l.push(p); } }); if (l.length) { trossos.push(l); } }
    function geom(o, props) {
      if (!o) { return; }
      var tt = props && (props.coordTimes || props.times);
      if (o.type === 'LineString') { linia(o.coordinates, tt); }
      else if (o.type === 'MultiLineString') { (o.coordinates || []).forEach(function (c, i) { linia(c, tt && Array.isArray(tt[0]) ? tt[i] : null); }); }
      else if (o.type === 'Point') { var p = cp(o.coordinates); if (p) { punts.push(p); } }
      else if (o.type === 'MultiPoint') { (o.coordinates || []).forEach(function (c) { var p = cp(c); if (p) { punts.push(p); } }); }
      else if (o.type === 'GeometryCollection') { (o.geometries || []).forEach(function (x) { geom(x, null); }); }
      else if (o.type === 'Feature') { if (!nom && o.properties) { nom = txt(o.properties.name) || txt(o.properties.nom) || txt(o.properties.title); } geom(o.geometry, o.properties); }
      else if (o.type === 'FeatureCollection') { if (!nom) { nom = txt(o.name); } (o.features || []).forEach(function (f) { geom(f, null); }); }
    }
    if (!g || typeof g !== 'object' || !g.type) { throw err('El fitxer JSON no és GeoJSON.'); }
    geom(g, null);
    var tipus = 'trk';
    if (!trossos.length && punts.length) { tipus = 'wpt'; trossos.push(punts); }
    return { nom: String(nom || ''), trossos: trossos, tipus: tipus, app: null };
  }

  // =================== FIT (Garmin, Wahoo, COROS, Suunto, exportació de Strava) ===================
  // Protocol FIT (Garmin FIT SDK): capçalera de 12/14 bytes amb «.FIT», registres de definició i de dades.
  // Només es llegeixen els missatges record (20): 0 position_lat, 1 position_long (semicercles, sint32),
  // 2 altitude (uint16, /5 − 500), 78 enhanced_altitude (uint32, /5 − 500), 253 timestamp (s des del 31-12-1989 UTC);
  // i el nom del curs (missatge course 31, camp 5). Capçaleres de temps comprimit incloses.
  var FIT_EPOCA = 631065600, SEMI = 180 / 2147483648;
  // file_id.manufacturer (FIT SDK, Profile.xlsx, tipus «manufacturer»)
  var FABRICANTS = { 1: 'Garmin', 23: 'Suunto', 32: 'Wahoo', 123: 'Polar', 265: 'Strava', 294: 'COROS' };
  function esFit(b) { return b.length >= 12 && (b[0] === 12 || b[0] === 14) && b[8] === 46 && b[9] === 70 && b[10] === 73 && b[11] === 84; }
  function fit(b) {
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), l = [], nom = '', ini = 0, nfit = 0, fab = null;
    while (ini + 12 <= b.length && esFit(b.subarray(ini))) {
      var hs = b[ini], mida = dv.getUint32(ini + 4, true), p = ini + hs, fi = Math.min(b.length, p + mida);
      if (!mida || p + mida > b.length) { fi = b.length; }     // fitxer tallat: llegim fins on es pugui
      var defs = {}, ultimTs = null;
      nfit++;
      while (p < fi) {
        var h = b[p++], d, loc;
        if (!(h & 0x80) && (h & 0x40)) {                      // definició (el bit 7 marca temps comprimit, que mai és definició)
          if (p + 5 > fi) { break; }
          var be = b[p + 1] === 1, gmn = dv.getUint16(p + 2, !be), nc = b[p + 4], camps = [], q = p + 5, tot = 0;
          for (var k = 0; k < nc; k++) { camps.push([b[q], b[q + 1], b[q + 2]]); tot += b[q + 1]; q += 3; }
          if (h & 0x20) { var nd = b[q++]; for (k = 0; k < nd; k++) { tot += b[q + 1]; q += 3; } }
          defs[h & 0x0F] = { be: be, gmn: gmn, camps: camps, tot: tot };
          p = q; continue;
        }
        var tsComp = null;
        if (h & 0x80) {                                        // capçalera de temps comprimit
          loc = (h >> 5) & 3;
          if (ultimTs != null) { var off = h & 0x1F; tsComp = (ultimTs & ~0x1F) + off + (off < (ultimTs & 0x1F) ? 0x20 : 0); tsComp >>>= 0; ultimTs = tsComp; }
        } else { loc = h & 0x0F; }
        d = defs[loc];
        if (!d) { throw err('El fitxer FIT està malmès (dades sense definició).'); }
        if (p + d.tot > fi) { break; }
        var q2 = p, v = {};
        for (k = 0; k < d.camps.length; k++) {
          var c = d.camps[k], le = !d.be;
          if (d.gmn === 20 || c[0] === 253 || (d.gmn === 31 && c[0] === 5) || (d.gmn === 0 && c[0] === 1)) {
            if (c[1] === 4) { v[c[0]] = (c[2] & 0x1F) === 5 ? dv.getInt32(q2, le) : dv.getUint32(q2, le); }
            else if (c[1] === 2) { v[c[0]] = dv.getUint16(q2, le); }
            if (d.gmn === 31 && c[0] === 5) { var bs = b.subarray(q2, q2 + c[1]), z = bs.indexOf(0); v.nom = utf8(z >= 0 ? bs.subarray(0, z) : bs); }
          }
          q2 += c[1];
        }
        p += d.tot;
        if (v[253] != null && v[253] !== 0xFFFFFFFF) { ultimTs = v[253]; }
        if (d.gmn === 31 && v.nom && !nom) { nom = v.nom; }
        if (d.gmn === 0 && v[1] != null && !fab) { fab = FABRICANTS[v[1]] || null; }
        if (d.gmn !== 20) { continue; }
        var la = v[0], lo = v[1];
        if (la == null || lo == null || la === 0x7FFFFFFF || lo === 0x7FFFFFFF) { continue; }
        var ele = v[78] != null && v[78] !== 0xFFFFFFFF ? v[78] / 5 - 500 : (v[2] != null && v[2] !== 0xFFFF ? v[2] / 5 - 500 : NaN);
        var ts = v[253] != null && v[253] !== 0xFFFFFFFF ? v[253] : tsComp;
        l.push(punt(la * SEMI, lo * SEMI, ele, ts != null ? (ts + FIT_EPOCA) * 1000 : undefined));
      }
      ini += hs + mida + 2;
      if (!mida) { break; }
    }
    if (!nfit) { throw err('El fitxer FIT no és vàlid.'); }
    return { nom: nom, trossos: l.length ? [l] : [], tipus: 'trk', app: fab };
  }

  // =================== descompressió: gzip i zip (KMZ, «exporta l'original» de Garmin) ===================
  // DecompressionStream('deflate-raw') si el navegador el té; si no, un inflador mínim (RFC 1951) aquí mateix.
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function inflaRaw(src, midaFinal) {
    var out = new Uint8Array(midaFinal || Math.max(1024, src.length * 4)), op = 0, pos = 0, bb = 0, bc = 0;
    function malmes() { return err('El fitxer comprimit està malmès.'); }
    function bits(n) { while (bc < n) { if (pos >= src.length) { throw malmes(); } bb |= src[pos++] << bc; bc += 8; } var v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v; }
    function cap(n) { if (op + n > out.length) { var o = new Uint8Array(Math.max(out.length * 2, op + n)); o.set(out.subarray(0, op)); out = o; } }
    function taula(lon, ini, n) {
      var cnt = new Uint16Array(16), sym = new Uint16Array(n), offs = new Uint16Array(16), i;
      for (i = 0; i < n; i++) { cnt[lon[ini + i]]++; }
      cnt[0] = 0;
      for (i = 1; i < 16; i++) { offs[i] = offs[i - 1] + cnt[i - 1]; }
      for (i = 0; i < n; i++) { if (lon[ini + i]) { sym[offs[lon[ini + i]]++] = i; } }
      return { cnt: cnt, sym: sym };
    }
    function desco(t) {
      var code = 0, first = 0, idx = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1); var c = t.cnt[len];
        if (code - c < first) { return t.sym[idx + (code - first)]; }
        idx += c; first += c; first <<= 1; code <<= 1;
      }
      throw malmes();
    }
    var fixL, fixD, ultim;
    do {
      ultim = bits(1); var tip = bits(2), tl, td;
      if (tip === 0) {
        bb = 0; bc = 0;
        if (pos + 4 > src.length) { throw malmes(); }
        var n = src[pos] | (src[pos + 1] << 8); pos += 4;
        cap(n); out.set(src.subarray(pos, pos + n), op); op += n; pos += n; continue;
      }
      if (tip === 1) {
        if (!fixL) {
          var lf = new Uint8Array(288), i;
          for (i = 0; i < 144; i++) { lf[i] = 8; } for (; i < 256; i++) { lf[i] = 9; } for (; i < 280; i++) { lf[i] = 7; } for (; i < 288; i++) { lf[i] = 8; }
          fixL = taula(lf, 0, 288); var df = new Uint8Array(30); df.fill(5); fixD = taula(df, 0, 30);
        }
        tl = fixL; td = fixD;
      } else if (tip === 2) {
        var hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19);
        for (i = 0; i < hc; i++) { cl[ORD[i]] = bits(3); }
        var tc = taula(cl, 0, 19), lens = new Uint8Array(hl + hd), k = 0;
        while (k < hl + hd) {
          var s = desco(tc);
          if (s < 16) { lens[k++] = s; }
          else {
            var rep, val = 0;
            if (s === 16) { if (!k) { throw malmes(); } val = lens[k - 1]; rep = 3 + bits(2); } else if (s === 17) { rep = 3 + bits(3); } else { rep = 11 + bits(7); }
            if (k + rep > hl + hd) { throw malmes(); }
            while (rep--) { lens[k++] = val; }
          }
        }
        tl = taula(lens, 0, hl); td = taula(lens, hl, hd);
      } else { throw malmes(); }
      for (;;) {
        var sy = desco(tl);
        if (sy < 256) { cap(1); out[op++] = sy; continue; }
        if (sy === 256) { break; }
        sy -= 257; if (sy >= 29) { throw malmes(); }
        var len = LB[sy] + bits(LE[sy]), ds = desco(td);
        if (ds >= 30) { throw malmes(); }
        var dd = DB[ds] + bits(DE[ds]);
        if (dd > op) { throw malmes(); }
        cap(len);
        for (var j = 0; j < len; j++) { out[op] = out[op - dd]; op++; }
      }
    } while (!ultim);
    return out.subarray(0, op);
  }
  var API = {};
  function infla(bytes, format, mida) {         // format: 'deflate-raw' | 'gzip'
    if (API.nativa !== false && typeof DecompressionStream === 'function' && typeof Response === 'function' && typeof Blob === 'function') {
      try {
        var ds = new DecompressionStream(format);
        return new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer()
          .then(function (b) { return new Uint8Array(b); }, function () { return infla2(bytes, format, mida); });
      } catch (e) { /* format no suportat: inflador propi */ }
    }
    return Promise.resolve().then(function () { return infla2(bytes, format, mida); });
  }
  function infla2(b, format, mida) {
    if (format === 'gzip') {
      if (b[0] !== 0x1f || b[1] !== 0x8b || b[2] !== 8) { throw err('El fitxer .gz està malmès.'); }
      var fl = b[3], p = 10;
      if (fl & 4) { p += 2 + (b[p] | (b[p + 1] << 8)); }
      if (fl & 8) { while (b[p++]) { /* nom */ } }
      if (fl & 16) { while (b[p++]) { /* comentari */ } }
      if (fl & 2) { p += 2; }
      var n = b.length >= 4 ? (b[b.length - 4] | (b[b.length - 3] << 8) | (b[b.length - 2] << 16) | (b[b.length - 1] << 24)) >>> 0 : 0;
      return inflaRaw(b.subarray(p), n > 0 && n < 512 * 1024 * 1024 ? n : 0);
    }
    return inflaRaw(b, mida);
  }
  var EXT_OK = /\.(kml|gpx|tcx|fit|geojson|json)$/i;
  function zip(b) {
    var dv = new DataView(b.buffer, b.byteOffset, b.byteLength), e = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) { if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; } }
    if (e < 0) { throw err('El fitxer .zip/.kmz està malmès.'); }
    var n = dv.getUint16(e + 10, true), p = dv.getUint32(e + 16, true), ents = [];
    for (i = 0; i < n && p + 46 <= b.length; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) { break; }
      var met = dv.getUint16(p + 10, true), cmida = dv.getUint32(p + 20, true), mida = dv.getUint32(p + 24, true);
      var ln = dv.getUint16(p + 28, true), lx = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      ents.push({ nom: utf8(b.subarray(p + 46, p + 46 + ln)), met: met, cmida: cmida, mida: mida, off: off });
      p += 46 + ln + lx + lc;
    }
    // KMZ: doc.kml (o el primer .kml de l'arrel); zip: el primer fitxer de traça que trobem
    var bons = ents.filter(function (x) { return EXT_OK.test(x.nom) && !/(^|\/)__MACOSX\//.test(x.nom); });
    bons.sort(function (a, c) { return pes(a.nom) - pes(c.nom); });
    function pes(nm) { return /(^|\/)doc\.kml$/i.test(nm) ? 0 : /\.kml$/i.test(nm) ? (nm.indexOf('/') < 0 ? 1 : 2) : 3; }
    var x = bons[0];
    if (!x) { throw err('Dins del fitxer comprimit no hi ha cap traça (GPX, KML, TCX, FIT o GeoJSON).'); }
    var lh = x.off, dades = b.subarray(lh + 30 + dv.getUint16(lh + 26, true) + dv.getUint16(lh + 28, true));
    dades = dades.subarray(0, x.cmida);
    if (x.met === 0) { return Promise.resolve({ nom: x.nom, bytes: dades, n: bons.length }); }
    if (x.met !== 8) { throw err('El fitxer comprimit fa servir un mètode que no sé llegir.'); }
    return infla(dades, 'deflate-raw', x.mida).then(function (r) { return { nom: x.nom, bytes: r, n: bons.length }; });
  }

  // =================== text ===================
  function utf8(b) { return new TextDecoder('utf-8').decode(b); }
  function aText(b) {
    var cap = utf8(b.subarray(0, 200)).replace(/^\uFEFF/, '');
    var m = /^\s*<\?xml[^>]*encoding\s*=\s*["']([^"']+)["']/i.exec(cap), enc = m ? m[1].toLowerCase() : 'utf-8';
    if (b[0] === 0xFF && b[1] === 0xFE) { enc = 'utf-16le'; } else if (b[0] === 0xFE && b[1] === 0xFF) { enc = 'utf-16be'; }
    var t;
    try { t = new TextDecoder(enc).decode(b); } catch (e) { t = utf8(b); }
    if (enc === 'utf-8' && t.indexOf('�') >= 0) { try { t = new TextDecoder('windows-1252').decode(b); } catch (e) { /* tal com és */ } }
    return t.replace(/^\uFEFF/, '');
  }

  // =================== detecció del format ===================
  function bytesDe(x) {
    if (x instanceof Uint8Array) { return x; }
    if (x instanceof ArrayBuffer) { return new Uint8Array(x); }
    if (ArrayBuffer.isView(x)) { return new Uint8Array(x.buffer, x.byteOffset, x.byteLength); }
    if (typeof x === 'string') { return new TextEncoder().encode(x); }
    return null;
  }
  function analitzaBytes(b, nomFitxer, prof) {
    if (!b || !b.length) { return Promise.reject(err('El fitxer és buit.')); }
    if (b[0] === 0x50 && b[1] === 0x4B && b[2] === 3 && b[3] === 4) {
      if (prof) { return Promise.reject(err('Fitxer comprimit dins d\'un altre: descomprimeix-lo primer.')); }
      return zip(b).then(function (z) {
        return analitzaBytes(z.bytes, z.nom, 1).then(function (r) {
          r.font = /\.kmz$/i.test(nomFitxer || '') || (r.font === 'kml') ? (r.font === 'kml' ? 'kmz' : r.font) : r.font;
          if (z.n > 1) { r.avisos.push('El fitxer comprimit conté diverses traces: n\'he obert una.'); }
          return r;
        });
      });
    }
    if (b[0] === 0x1f && b[1] === 0x8b) {
      if (prof) { return Promise.reject(err('Fitxer comprimit dins d\'un altre: descomprimeix-lo primer.')); }
      return infla(b, 'gzip').then(function (r) { return analitzaBytes(r, (nomFitxer || '').replace(/\.gz$/i, ''), 1); });
    }
    return Promise.resolve().then(function () { var c = cru(b); return acaba(c.g, c.font, nomFitxer); });
  }
  function cru(b) {                     // bytes sense comprimir → {g: {nom, trossos, tipus, app}, font}, abans de netejar
    var g, font;
    if (esFit(b)) { g = fit(b); font = 'fit'; }
    else {
      var t = aText(b), s = t.replace(/^[\s\uFEFF]+/, '');
      if (s[0] === '{' || s[0] === '[') { g = geojson(s); font = 'geojson'; }
      else if (s[0] === '<') {
        var arrel = llegeixXml(s);
        if (arrel.n === 'gpx') { g = gpx(arrel); font = 'gpx'; }
        else if (arrel.n === 'kml') { g = kml(arrel); font = 'kml'; }
        else if (arrel.n === 'trainingcenterdatabase') { g = tcx(arrel); font = 'tcx'; }
        else if (arrel.n === 'html' || /^<!doctype html/i.test(s)) { throw err('Això és una pàgina web, no una traça. Desa la ruta com a GPX des del servei on la tens i torna-ho a provar.'); }
        else { throw err('No reconec aquest XML: ha de ser GPX, KML o TCX.'); }
      }
      else if (/^BZh/.test(s) || (b.length > 262 && utf8(b.subarray(257, 262)) === 'ustar')) { throw err('Aquest fitxer està comprimit (bzip2 o tar): descomprimeix-lo i obre el GPX de dins.'); }
      else if (/^https?:\/\//i.test(s)) { throw err('Això és un enllaç, no un fitxer. Obre\'l, baixa\'n el GPX i puja\'l aquí.'); }
      else { throw err('No reconec el format del fitxer. Accepto GPX, KML, KMZ, TCX, FIT i GeoJSON.'); }
      // Una baixada interrompuda no té l'etiqueta de tancament: es llegeix el que hi ha, però s'avisa
      if (arrel) { g.tallat = !new RegExp('</(?:[\\w-]+:)?' + arrel.n + '\\s*>', 'i').test(s.slice(-2000)); }
    }
    return { g: g, font: font };
  }

  // =================== neteja ===================
  function valid(p) {
    return isFinite(p.lat) && isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(Math.abs(p.lat) < 1e-6 && Math.abs(p.lon) < 1e-6);
  }
  function treuDuplicats(l) {
    var o = []; for (var i = 0; i < l.length; i++) { if (!o.length || dist(o[o.length - 1], l[i]) >= DUP_M) { o.push(l[i]); } } return o;
  }
  function mediana(l) {
    if (l.length < 2) { return 0; }
    var d = []; for (var i = 1; i < l.length; i++) { d.push(dist(l[i - 1], l[i])); }
    d.sort(function (a, b) { return a - b; }); return d[d.length >> 1];
  }
  // Talla la traça on hi ha un salt > SALT_M. Un punt (o fins a 5) que salta lluny i torna és un error de GPS: es treu.
  function treuSalts(l, info) {
    if (l.length < 3 || mediana(l) > DENS_M) { return [l]; }
    var trossos = [], cur = [l[0]];
    for (var i = 1; i < l.length; i++) {
      var u = cur[cur.length - 1];
      if (dist(u, l[i]) <= SALT_M) { cur.push(l[i]); continue; }
      var torna = -1;
      for (var k = i + 1; k < Math.min(l.length, i + 6); k++) { if (dist(u, l[k]) <= SALT_M) { torna = k; break; } }
      if (torna > 0) { info.pics += torna - i; i = torna - 1; continue; }
      trossos.push(cur); cur = [l[i]];
    }
    trossos.push(cur);
    return trossos;
  }
  // Uneix trossos seguits si l'un comença a menys de SALT_M d'on acaba l'anterior; si queden cadenes separades, la més llarga
  function uneix(trossos, info) {
    var cadenes = [];
    trossos.forEach(function (t) {
      var c = cadenes[cadenes.length - 1];
      if (c && dist(c[c.length - 1], t[0]) <= SALT_M) { for (var i = 0; i < t.length; i++) { c.push(t[i]); } } else { var nc = t.slice(); nc.nom = t.nom; cadenes.push(nc); }
    });
    if (cadenes.length <= 1) { return cadenes[0] || []; }
    var ll = cadenes.map(llargada), mx = 0;
    for (var i = 1; i < ll.length; i++) { if (ll[i] > ll[mx]) { mx = i; } }
    info.cadenes = cadenes.length; info.llarga = ll[mx];
    return cadenes[mx];
  }
  // Douglas–Peucker iteratiu, distància al segment en metres (projecció equirectangular local)
  function douglasPeucker(l, tol) {
    if (l.length < 3) { return l.slice(); }
    var la0 = l[0].lat * Math.PI / 180, kx = 111320 * Math.cos(la0), ky = 110540;
    var xs = new Float64Array(l.length), ys = new Float64Array(l.length), keep = new Uint8Array(l.length), i;
    for (i = 0; i < l.length; i++) { xs[i] = l[i].lon * kx; ys[i] = l[i].lat * ky; }
    keep[0] = keep[l.length - 1] = 1;
    var pila = [0, l.length - 1], t2 = tol * tol;
    while (pila.length) {
      var b = pila.pop(), a = pila.pop(), dx = xs[b] - xs[a], dy = ys[b] - ys[a], dd = dx * dx + dy * dy, mx = -1, mi = -1;
      for (i = a + 1; i < b; i++) {
        var px = xs[i] - xs[a], py = ys[i] - ys[a], u = dd ? (px * dx + py * dy) / dd : 0;
        u = u < 0 ? 0 : u > 1 ? 1 : u;
        var ex = px - u * dx, ey = py - u * dy, d2 = ex * ex + ey * ey;
        if (d2 > mx) { mx = d2; mi = i; }
      }
      if (mx > t2) { keep[mi] = 1; pila.push(a, mi, mi, b); }
    }
    var o = []; for (i = 0; i < l.length; i++) { if (keep[i]) { o.push(l[i]); } } return o;
  }
  // Anada i tornada (BETA): almenys el 70 % de la segona meitat (per distància) passa a menys de 50 m de la primera meitat.
  // Circular: comença i acaba a menys de 200 m sense repetir el camí. La resta, lineal.
  function forma(l) {
    var D = llargada(l), res = { tipus: 'lineal', solapament: 0, gir: null };
    if (l.length < 3 || D < 300) { return res; }
    var PAS = 20, m = [], acum = 0, seg = 0;   // remostreig cada 20 m
    m.push({ lat: l[0].lat, lon: l[0].lon, d: 0, i: 0 });
    for (var i = 1; i < l.length; i++) {
      var a = l[i - 1], b = l[i], dd = dist(a, b); if (!dd) { continue; }
      var t = PAS - seg;
      while (t <= dd) { var f = t / dd; m.push({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, d: acum + t, i: i }); t += PAS; }
      seg = dd - (t - PAS); acum += dd;
    }
    var mig = D / 2, R = 50, kx = 111320 * Math.cos(l[0].lat * Math.PI / 180), ky = 110540, graella = {};
    function clau(p) { return Math.floor(p.lon * kx / R) + ',' + Math.floor(p.lat * ky / R); }
    m.forEach(function (p) { if (p.d <= mig) { var k = clau(p); (graella[k] || (graella[k] = [])).push(p); } });
    var n2 = 0, prop = 0;
    m.forEach(function (p) {
      if (p.d <= mig) { return; }
      n2++;
      var cx = Math.floor(p.lon * kx / R), cy = Math.floor(p.lat * ky / R), ok = false;
      for (var x = cx - 1; x <= cx + 1 && !ok; x++) { for (var y = cy - 1; y <= cy + 1 && !ok; y++) { var g = graella[x + ',' + y]; if (g) { for (var j = 0; j < g.length; j++) { if (dist(p, g[j]) <= R) { ok = true; break; } } } } }
      if (ok) { prop++; }
    });
    res.solapament = n2 ? prop / n2 : 0;
    if (res.solapament >= 0.7) {
      res.tipus = 'anada-tornada';
      var mx = 0, mi = 0; l.forEach(function (p, k) { var d0 = dist(l[0], p); if (d0 > mx) { mx = d0; mi = k; } });
      res.gir = { i: mi, lat: l[mi].lat, lon: l[mi].lon };
    } else if (dist(l[0], l[l.length - 1]) <= 200) { res.tipus = 'circular'; }
    return res;
  }

  // noms de traça que posen els GPS i les apps per defecte: llavors val més el nom del document o del fitxer
  var GENERIC = /^(active log|current track|track|path|route|ruta|line|l[íi]nia|untitled|sin t[íi]tulo|sense t[íi]tol)?[\s:_#-]*(path|track|log)?[\s:_#-]*\d*$/i;
  function acaba(g, font, nomFitxer) {
    var avisos = [], info = { pics: 0 }, n0 = 0;
    var nValids = 0;
    var trossos = g.trossos.map(function (t) { n0 += t.length; var v = t.filter(valid); nValids += v.length; var d = treuDuplicats(v); d.nom = t.nom; return d; }).filter(function (t) { return t.length; });
    if (!n0) { throw err(font === 'fit' ? 'El fitxer FIT no té cap punt amb posició GPS (potser és una activitat sense GPS, com una cinta o un rodet).' : 'No hi he trobat cap traça (ni track, ni ruta, ni punts).'); }
    if (!nValids) { throw err('Tots els punts del fitxer tenen coordenades no vàlides o (0, 0).'); }
    var dens = g.tipus !== 'wpt';
    var parts = [];
    trossos.forEach(function (t) { (dens ? treuSalts(t, info) : [t]).forEach(function (x) { x.nom = t.nom; parts.push(x); }); });
    var cad = uneix(parts, info), l = treuDuplicats(cad);
    if (l.length < 2) { throw err('No hi he trobat cap traça (calen almenys dos punts).'); }
    if (g.tallat) { avisos.push('El fitxer està tallat: la ruta pot ser incompleta.'); }
    if (g.tipus === 'rte') { avisos.push('El fitxer només té una ruta (punts de pas), no un track gravat.'); }
    if (g.tipus === 'wpt') { avisos.push('El fitxer només té punts solts: els he unit en l\'ordre del fitxer.'); }
    var nd = n0 - nValids;
    if (nd) { avisos.push(nd === 1 ? 'He tret 1 punt amb coordenades no vàlides o (0, 0).' : 'He tret ' + nd.toLocaleString('ca-ES') + ' punts amb coordenades no vàlides o (0, 0).'); }
    if (info.pics) { avisos.push(info.pics === 1 ? 'He tret 1 punt erroni (salt de GPS de més de 2 km).' : 'He tret ' + info.pics.toLocaleString('ca-ES') + ' punts erronis (salts de GPS de més de 2 km).'); }
    if (info.cadenes) { avisos.push('El fitxer té ' + info.cadenes + ' traces separades: he agafat la més llarga (' + km(info.llarga) + ' km).'); }
    if (l.length > MAX_PUNTS) {
      var n1 = l.length, tol = DP_M;
      l = douglasPeucker(l, tol);
      while (l.length > MAX_PUNTS) { tol *= 2; l = douglasPeucker(l, tol); }
      avisos.push('Traça amb molts punts (' + n1.toLocaleString('ca-ES') + '): s\'ha simplificat sense moure-la més de ' + tol + '\u00a0m.');
    }
    if (l.every(function (p) { return p.ele == null || p.ele === 0; })) { l.forEach(function (p) { delete p.ele; }); }
    var bo = function (x) { x = String(x || '').replace(/\s+/g, ' ').trim(); return x && !GENERIC.test(x) ? x : ''; };
    var nom = bo(cad.nom) || bo(g.nom) || String(nomFitxer || '').replace(/^.*[\\\/]/, '').replace(/(\.[a-z0-9]{2,7})+$/i, '') || String(cad.nom || g.nom || '').trim() || 'Ruta importada';
    return { nom: nom.slice(0, 120), punts: l, font: font, app: g.app || null, tipus: g.tipus, dist: llargada(l), forma: forma(l), avisos: avisos };
  }

  // =================== entrada ===================
  // fitxer: File/Blob (navegador), o bytes (Uint8Array/ArrayBuffer/Buffer) o text; nomFitxer opcional (per al nom i el .kmz)
  function llegeix(fitxer, nomFitxer) {
    if (!fitxer) { return Promise.reject(err('No has triat cap fitxer.')); }
    var nm = nomFitxer || fitxer.name || '';
    if (typeof Blob !== 'undefined' && fitxer instanceof Blob) {
      if (!fitxer.size) { return Promise.reject(err('El fitxer és buit.')); }
      if (fitxer.size > MIDA_MAX) { return Promise.reject(err('El fitxer és massa gran (més de 60 MB).')); }
      var ab = fitxer.arrayBuffer ? fitxer.arrayBuffer() : new Promise(function (ok, ko) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { ko(err('No s\'ha pogut llegir el fitxer.')); }; r.readAsArrayBuffer(fitxer); });
      return ab.then(function (b) { return analitzaBytes(new Uint8Array(b), nm, 0); });
    }
    var b = bytesDe(fitxer);
    if (!b) { return Promise.reject(err('No s\'ha pogut llegir el fitxer.')); }
    return analitzaBytes(b, nm, 0);
  }

  // =================== enllaços enganxats ===================
  // Passos comprovats a l'ajuda oficial (desembre 2026): Strava 216918437 i 15401749, Wikiloc 520, Komoot 10115477099674,
  // Garmin (via Strava 15402167), Suunto FAQ «What type of files can I export from the Suunto app».
  var INSTRUCCIONS = {
    strava: {
      nom: 'Strava',
      avis: 'No puc baixar la ruta des de l\'enllaç: Strava no ho permet des d\'una altra web. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'Obre l\'activitat o la ruta a strava.com, des de l\'ordinador (l\'app del mòbil no exporta).',
        'Activitat: menú «…» → «Export GPX». Ruta: icona de la fletxa avall → «GPX».',
        'Arrossega aquí el fitxer .gpx que s\'ha baixat.'
      ],
      nota: 'D\'activitats d\'altres esportistes només es pot baixar el GPX si no són privades («Només tu»).',
      ajuda: 'https://support.strava.com/hc/en-us/articles/216918437-Exporting-your-Activity'
    },
    wikiloc: {
      nom: 'Wikiloc',
      avis: 'No puc baixar la ruta des de l\'enllaç: Wikiloc no ho permet des d\'una altra web. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'Obre la ruta a wikiloc.com.',
        'Botó de descàrrega (a dalt a la dreta) → format .gpx → tria la traça original (no la simplificada de 500 punts).',
        'Arrossega aquí el fitxer .gpx que s\'ha baixat.'
      ],
      nota: '',
      ajuda: 'https://help.wikiloc.com/article/520-how-to-download-trails-from-the-web'
    },
    komoot: {
      nom: 'Komoot',
      avis: 'No puc baixar la ruta des de l\'enllaç: Komoot no ho permet des d\'una altra web. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'A komoot (web o app): Perfil → «Rutes planificades» o «Activitats fetes» → obre la ruta.',
        'Tria «Download GPX file» (baixa el fitxer GPX).',
        'Arrossega aquí el fitxer .gpx que s\'ha baixat.'
      ],
      nota: 'Komoot només deixa exportar rutes que comencen en una regió desbloquejada al teu compte.',
      ajuda: 'https://support.komoot.com/hc/articles/10115477099674'
    },
    garmin: {
      nom: 'Garmin Connect',
      avis: 'No puc baixar la ruta des de l\'enllaç: Garmin Connect no ho permet des d\'una altra web. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'A connect.garmin.com (ordinador): Activitats → obre l\'activitat (o Entrenament → Recorreguts).',
        'Icona de l\'engranatge (a dalt a la dreta) → «Export to GPX» (o «Export File»: un .zip amb el FIT original).',
        'Arrossega aquí el .gpx o el .zip: tots dos van bé.'
      ],
      nota: '',
      ajuda: 'https://support.strava.com/en-us/articles/15402167-exporting-files-from-garmin-connect'
    },
    suunto: {
      nom: 'Suunto',
      avis: 'No puc baixar la ruta des de l\'enllaç: Suunto no ho permet des d\'una altra web. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'A l\'app Suunto, obre l\'entrenament o la ruta.',
        'Toca els tres punts (a dalt a la dreta) → «GPX» → desa el fitxer o comparteix-lo.',
        'Arrossega aquí el fitxer .gpx.'
      ],
      nota: 'Els entrenaments sense GPS només es poden exportar en FIT i no tenen traça.',
      ajuda: 'https://www.suunto.com/Support/faq-articles/suunto-app/what-type-of-files-can-i-export-from-the-suunto-app/'
    },
    general: {
      nom: '',
      avis: 'No puc baixar la ruta des de l\'enllaç: des del navegador no es poden llegir rutes d\'altres webs. Exporta\'n el GPX i arrossega\'l aquí.',
      passos: [
        'Al servei on tens la ruta, busca «Exporta» o «Descarrega» i tria GPX (també van bé KML, KMZ, TCX, FIT i GeoJSON).',
        'Arrossega aquí el fitxer que s\'ha baixat.'
      ],
      nota: '',
      ajuda: ''
    }
  };
  var SERVEIS = [[/(^|\.)strava\.(com|app\.link)$|^strava\.app\.link$/i, 'strava'], [/(^|\.)wikiloc\.com$/i, 'wikiloc'], [/(^|\.)komoot\.(com|de)$|^komoot\.app\.link$/i, 'komoot'],
    [/(^|\.)garmin\.(com|cn)$/i, 'garmin'], [/(^|\.)suunto\.com$|(^|\.)sports-tracker\.com$/i, 'suunto']];
  // text enganxat → null si no és un enllaç; si ho és: {servei, nom, passos, nota, ajuda, avis}
  function instruccions(text0) {
    var m = /https?:\/\/[^\s<>"']+/i.exec(String(text0 || ''));
    if (!m) { return null; }
    var host = '';
    try { host = new URL(m[0]).hostname.replace(/^www\./, ''); } catch (e) { return null; }
    var s = 'general';
    for (var i = 0; i < SERVEIS.length; i++) { if (SERVEIS[i][0].test(host)) { s = SERVEIS[i][1]; break; } }
    var I = INSTRUCCIONS[s];
    return {
      servei: s, url: m[0], nom: I.nom || host, passos: I.passos.slice(), nota: I.nota, ajuda: I.ajuda,
      avis: I.avis
    };
  }

  // =================== exportació ===================
  function xe(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function c6(v) { return (Math.round(v * 1e6) / 1e6).toFixed(6); }
  function eleDe(p) { var e = p.ele != null ? p.ele : p.alt; return e != null && isFinite(e) ? e : null; }
  function ptX(tag, p, dins) {
    var e = eleDe(p);
    return '<' + tag + ' lat="' + c6(p.lat) + '" lon="' + c6(p.lon) + '">' + (e != null ? '<ele>' + Math.round(e * 10) / 10 + '</ele>' : '') +
      (p.t ? '<time>' + new Date(p.t).toISOString().replace('.000Z', 'Z') + '</time>' : '') + (dins || '') + '</' + tag + '>';
  }
  function ll(x) { return Array.isArray(x) ? { lat: x[0], lon: x[1], ele: x[2] } : x; }

  // Noms dels punts de control al fitxer exportat, en l'idioma de la pàgina (idioma.js)
  function nomCtl(i, n) { var t = window.tradueix || function (x) { return x; }; return t(i === 0 ? 'Inici de la ruta' : i === n - 1 ? 'Final de la ruta' : 'Punt ' + i); }
  // o = {nom, desc, traca:[{lat,lon,ele?}|[lat,lon,ele?]], control:[{lat,lon,nom?}], web}
  function aGpx(o) {
    var tr = (o.traca || []).map(ll), ct = (o.control || []).map(ll), nom = o.nom || 'Ruta';
    var s = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<gpx version="1.1" creator="La neu en xifres" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
      ' xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
      '<metadata><name>' + xe(nom) + '</name>' + (o.desc ? '<desc>' + xe(o.desc) + '</desc>' : '') +
      (o.web ? '<link href="' + xe(o.web) + '"><text>La neu en xifres</text></link>' : '') + '<time>' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</time></metadata>'];
    if (ct.length) {
      s.push('<rte><name>' + xe(nom) + '</name>' + ct.map(function (p, i) { return ptX('rtept', p, '<name>' + xe(p.nom || nomCtl(i, ct.length)) + '</name>'); }).join('') + '</rte>');
    }
    if (tr.length) { s.push('<trk><name>' + xe(nom) + '</name><trkseg>' + tr.map(function (p) { return ptX('trkpt', p); }).join('') + '</trkseg></trk>'); }
    s.push('</gpx>');
    return s.join('\n');
  }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function coord(p) { var e = eleDe(p); return e != null ? [r6(p.lon), r6(p.lat), Math.round(e * 10) / 10] : [r6(p.lon), r6(p.lat)]; }
  function aGeoJson(o) {
    var tr = (o.traca || []).map(ll), ct = (o.control || []).map(ll), f = [];
    if (tr.length > 1) { f.push({ type: 'Feature', properties: { name: o.nom || 'Ruta', rol: 'traca' }, geometry: { type: 'LineString', coordinates: tr.map(coord) } }); }
    ct.forEach(function (p, i) { f.push({ type: 'Feature', properties: { name: p.nom || nomCtl(i, ct.length), rol: 'control', ordre: i }, geometry: { type: 'Point', coordinates: coord(p) } }); });
    return JSON.stringify({ type: 'FeatureCollection', name: o.nom || 'Ruta', features: f });
  }
  // Encoded Polyline Algorithm Format (Google Maps Platform): precisió 1e-5 per defecte
  function codifica(punts, prec) {
    var k = Math.pow(10, prec == null ? 5 : prec), s = '', pla = 0, plo = 0;
    function e(v) { v = v < 0 ? ~(v << 1) : v << 1; var o = ''; while (v >= 0x20) { o += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return o + String.fromCharCode(v + 63); }
    punts.map(ll).forEach(function (p) { var a = Math.round(p.lat * k), b = Math.round(p.lon * k); s += e(a - pla) + e(b - plo); pla = a; plo = b; });
    return s;
  }
  function descodifica(s, prec) {
    var k = Math.pow(10, prec == null ? 5 : prec), i = 0, la = 0, lo = 0, o = [];
    function d() { var r = 0, sh = 0, b; do { if (i >= s.length) { throw err('Enllaç de ruta malmès.'); } b = s.charCodeAt(i++) - 63; r |= (b & 0x1f) << sh; sh += 5; } while (b >= 0x20); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { la += d(); lo += d(); o.push({ lat: la / k, lon: lo / k }); }
    return o;
  }
  // Enllaç curt: els punts de control (o, si no n'hi ha, la traça simplificada fins que l'enllaç faci < 1.800 caràcters)
  // base: p. ex. 'https://laneuenxifres.cat/muntanya.html'. Paràmetres: r (polyline), m (mode), n (nom), t=1 si és traça.
  function enllacCurt(o, base) {
    var pts = (o.control && o.control.length > 1 ? o.control : o.traca || []).map(ll), esTraca = !(o.control && o.control.length > 1), tol = 5;
    if (pts.length < 2) { throw err('Calen almenys dos punts per fer l\'enllaç.'); }
    var r = codifica(pts);
    while (esTraca && r.length > 1500 && tol < 5000) { r = codifica(douglasPeucker(pts, tol)); tol *= 2; }
    var q = '?r=' + encodeURIComponent(r) + (o.mode ? '&m=' + encodeURIComponent(o.mode) : '') + (o.nom ? '&n=' + encodeURIComponent(String(o.nom).slice(0, 60)) : '') + (esTraca ? '&t=1' : '');
    return (base || '') + q + '#ruta';
  }
  function llegeixEnllac(url) {
    var q = String(url || ''), m = /[?&]r=([^&#]+)/.exec(q);
    if (!m) { return null; }
    var g = function (k) { var x = new RegExp('[?&]' + k + '=([^&#]*)').exec(q); return x ? decodeURIComponent(x[1].replace(/\+/g, ' ')) : null; };
    var pts = descodifica(decodeURIComponent(m[1]));
    if (pts.length < 2 || !pts.every(valid)) { throw err('Enllaç de ruta malmès.'); }
    return { punts: pts, mode: g('m'), nom: g('n'), traca: g('t') === '1' };
  }
  function desa(text0, nomFitxer, tipus) {
    var blob = new Blob([text0], { type: tipus || 'application/octet-stream' }), u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = nomFitxer; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function nomFitxer(nom, ext) { return (String(nom || 'ruta').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'ruta') + '.' + ext; }

  API.llegeix = llegeix;
  API.instruccions = instruccions;
  API.INSTRUCCIONS = INSTRUCCIONS;
  API.aGpx = aGpx;
  API.aGeoJson = aGeoJson;
  API.desaGpx = function (o) { desa(aGpx(o), nomFitxer(o.nom, 'gpx'), 'application/gpx+xml'); };
  API.desaGeoJson = function (o) { desa(aGeoJson(o), nomFitxer(o.nom, 'geojson'), 'application/geo+json'); };
  API.polyline = { codifica: codifica, descodifica: descodifica };
  API.enllacCurt = enllacCurt;
  API.llegeixEnllac = llegeixEnllac;
  API.douglasPeucker = douglasPeucker;
  API.forma = forma;
  API.dist = dist;
  API._intern = { llegeixXml: llegeixXml, inflaRaw: inflaRaw, cru: cru };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; }
  if (root) { root.RutaImporta = API; }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : this);
