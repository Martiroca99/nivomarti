// GPX amb la neu: el traçat d'una ruta (eina «Planifica la sortida» de muntanya.html o pàgines rutes/*.html) amb
// la neu de l'última imatge Sentinel-2 marcada perquè es vegi al mòbil o al GPS:
//  - el traçat sencer (amb l'altitud del relleu),
//  - els trams amb neu o clapes, com a traçat a part (cian), i els trams de 30° o més a tocar (vermell),
//  - punts: sortida, final, on comença la neu continuada i l'inici de cada tram de 30° o més.
// Mateixes regles que la resta del web (ruta.js / scripts/llocs.py): mostres cada 25 m, «dret» = pendent màxim a ~60 m ≥ 30°,
// trams de 30° agrupats si són a menys de 100 m i només si fan 40 m o més o passen de 35°. No calcula res de nou: escriu el que ja s'ha calculat.
(function () {
  'use strict';
  var WEB = 'https://martiroca99.github.io/nivomarti/';
  var TXT = {
    ca: { neu: 'Neu i clapes (Sentinel-2, {0})', dret: 'Terreny de 30° o més', ini: 'Sortida', fi: 'Final', calca: 'Neu continuada ({0} m)',
      calca_d: 'A partir d\'aquí, almenys el 70 % dels 400 m següents són neu o clapes segons la imatge Sentinel-2 del {0}.',
      tram: 'Pendent {0}° {1}', tram_neu: 'amb neu', tram_sec: 'sense neu', tram_d: 'Tram de terreny de 30° o més (a ~60 m del traçat), fins a {0}°. Consulta el butlletí d\'allaus de l\'ICGC.',
      desc: 'Neu segons la imatge Sentinel-2 del {0} (La neu en xifres). Traçat aproximat: no substitueix el teu criteri ni el butlletí d\'allaus.' },
    es: { neu: 'Nieve y manchas (Sentinel-2, {0})', dret: 'Terreno de 30° o más', ini: 'Salida', fi: 'Final', calca: 'Nieve continua ({0} m)',
      calca_d: 'A partir de aquí, al menos el 70 % de los 400 m siguientes son nieve o manchas según la imagen Sentinel-2 del {0}.',
      tram: 'Pendiente {0}° {1}', tram_neu: 'con nieve', tram_sec: 'sin nieve', tram_d: 'Tramo de terreno de 30° o más (a ~60 m del trazado), hasta {0}°. Consulta el boletín de aludes del ICGC.',
      desc: 'Nieve según la imagen Sentinel-2 del {0} (La nieve en cifras). Trazado aproximado: no sustituye tu criterio ni el boletín de aludes.' },
    en: { neu: 'Snow and patches (Sentinel-2, {0})', dret: 'Terrain of 30° or steeper', ini: 'Start', fi: 'End', calca: 'Continuous snow ({0} m)',
      calca_d: 'From here, at least 70 % of the next 400 m is snow or patchy snow according to the Sentinel-2 image of {0}.',
      tram: '{0}° slope {1}', tram_neu: 'with snow', tram_sec: 'without snow', tram_d: 'Stretch of 30° or steeper terrain (within ~60 m of the track), up to {0}°. Check the ICGC avalanche bulletin.',
      desc: 'Snow from the Sentinel-2 image of {0} (Snow in Numbers). Approximate track: it does not replace your judgement or the avalanche bulletin.' }
  };
  function f(t) { var a = arguments; return t.replace(/\{(\d)\}/g, function (m, i) { return a[Number(i) + 1]; }); }
  function x(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]; }); }
  function c5(v) { return (Math.round(v * 1e6) / 1e6).toFixed(6); }
  function ambNeu(p) { return p.neu === 'neu' || p.neu === 'clapes'; }
  function pt(tag, p, dins) {
    return '<' + tag + ' lat="' + c5(p.lat) + '" lon="' + c5(p.lon) + '">' + (p.alt != null ? '<ele>' + Math.round(p.alt) + '</ele>' : '') + (dins || '') + '</' + tag + '>';
  }
  // Trams contigus que compleixen una condició (cada tram comparteix el punt final amb el següent, com al mapa)
  function trams(m, cond) {
    var out = [], cur = null;
    m.forEach(function (p, i) {
      if (cond(p)) { if (!cur) { cur = [i > 0 ? m[i - 1] : p]; out.push(cur); } cur.push(p); } else if (cur) { cur.push(p); cur = null; }
    });
    return out.filter(function (t) { return t.length >= 3; });
  }
  function tramsDrets(m) {   // com ruta.js resumeix()
    var tr = [], cur = null;
    m.forEach(function (p) {
      if (!(p.pmax >= 30)) { return; }
      if (!cur || p.d - cur.fi.d > 100) { cur = { ini: p, fi: p, pmax: p.pmax, neu: 0, n: 0 }; tr.push(cur); }
      cur.fi = p; cur.n++; if (p.pmax > cur.pmax) { cur.pmax = p.pmax; } if (ambNeu(p)) { cur.neu++; }
    });
    return tr.filter(function (t) { return t.fi.d - t.ini.d >= 40 || t.pmax >= 35; });
  }
  function colorTrk(gpxx, hex) {
    return '<extensions><gpxx:TrackExtension><gpxx:DisplayColor>' + gpxx + '</gpxx:DisplayColor></gpxx:TrackExtension><osmand:color>' + hex + '</osmand:color></extensions>';
  }
  // o = { nom, data (AAAA-MM-DD), punts: [{lat, lon, alt, d, neu, pmax}], calca: {lat, lon, alt (tal com la mostra la pàgina)} | null, fitxer }
  function gpx(o) {
    var lg = (document.documentElement.lang || 'ca').slice(0, 2), T = TXT[lg] || TXT.ca, m = o.punts, dt = o.data;
    if (o.data) {
      try { var q = o.data.split('-'); dt = new Date(Date.UTC(+q[0], q[1] - 1, +q[2])).toLocaleDateString({ es: 'es-ES', en: 'en-GB' }[lg] || 'ca-ES', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (e) { /* la data ISO */ }
    }
    var s = ['<?xml version="1.0" encoding="UTF-8"?>',
      '<gpx version="1.1" creator="La neu en xifres" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"' +
      ' xmlns:gpxx="http://www.garmin.com/xmlschemas/GpxExtensions/v3" xmlns:osmand="https://osmand.net"' +
      ' xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">',
      '<metadata><name>' + x(o.nom) + '</name><desc>' + x(f(T.desc, dt)) + '</desc><link href="' + WEB + '"><text>' + x(WEB) + '</text></link>' +
      (o.data ? '<time>' + o.data + 'T12:00:00Z</time>' : '') + '</metadata>'];
    s.push(pt('wpt', m[0], '<name>' + x(T.ini) + '</name><sym>Flag, Green</sym>'));
    s.push(pt('wpt', m[m.length - 1], '<name>' + x(T.fi) + '</name><sym>Summit</sym>'));
    if (o.calca) { s.push(pt('wpt', o.calca, '<name>' + x(f(T.calca, Math.round(o.calca.alt).toLocaleString({ es: 'es-ES', en: 'en-GB' }[lg] || 'ca-ES'))) + '</name><desc>' + x(f(T.calca_d, dt)) + '</desc><sym>Skiing Area</sym>')); }
    tramsDrets(m).forEach(function (t) {
      var nn = t.neu / t.n >= 0.4;
      s.push(pt('wpt', t.ini, '<name>' + x(f(T.tram, Math.round(t.pmax), nn ? T.tram_neu : T.tram_sec)) + '</name><desc>' + x(f(T.tram_d, Math.round(t.pmax))) + '</desc><sym>' + (nn ? 'Danger Area' : 'Caution') + '</sym>'));
    });
    s.push('<trk><name>' + x(o.nom) + '</name>' + colorTrk('DarkBlue', '#12345f') + '<trkseg>' + m.map(function (p) { return pt('trkpt', p); }).join('') + '</trkseg></trk>');
    var tn = trams(m, ambNeu);
    if (tn.length) {
      s.push('<trk><name>' + x(f(T.neu, dt)) + '</name>' + colorTrk('Cyan', '#22d3ee') +
        tn.map(function (t) { return '<trkseg>' + t.map(function (p) { return pt('trkpt', p); }).join('') + '</trkseg>'; }).join('') + '</trk>');
    }
    var td = trams(m, function (p) { return p.pmax >= 30; });
    if (td.length) {
      s.push('<trk><name>' + x(T.dret) + '</name>' + colorTrk('Red', '#e11d48') +
        td.map(function (t) { return '<trkseg>' + t.map(function (p) { return pt('trkpt', p); }).join('') + '</trkseg>'; }).join('') + '</trk>');
    }
    s.push('</gpx>');
    return s.join('\n');
  }
  function desa(o) {
    var blob = new Blob([gpx(o)], { type: 'application/gpx+xml' }), u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = o.fitxer || 'ruta-neu.gpx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  window.GpxNeu = { gpx: gpx, desa: desa };
})();
