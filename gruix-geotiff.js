// Mapa «Gruix de neu» en GeoTIFF (botó «Baixa'l (GeoTIFF)» de la llegenda, gruix.js). El fitxer es fa al navegador amb els mateixos valors i la
// mateixa graella que es pinten, sense tornar a mostrejar res: no es desa cap fitxer al servidor. EPSG:3857, Int16, centímetres.
// Banda 1: gruix. Bandes 2 i 3: entre quins gruixos cauen 8 de cada 10 mesures (buides on el mapa tampoc no dona marge). -9999: fora del mapa.
(function (arrel) {
  'use strict';
  var BUIT = -9999, RADI = 6378137, FILES = 64;
  function mercY(lat) { return Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); }
  function xml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // e: Gruix (dadesTif). Torna les tres bandes. inf i vella: com imatgeDe i vistDe, a gruix.js
  function bandes(e) {
    var n = e.w * e.h, g = new Int16Array(n).fill(BUIT), a = new Int16Array(n).fill(BUIT), b = new Int16Array(n).fill(BUIT), m = [];
    for (var i = 0; i < n; i++) {
      var inf = e.inf[i], v = e.val[i]; if (!inf || e.alt[i] < e.zMin) { continue; }
      g[i] = v;
      if (!v || (!(inf >> 4 & 3) && !e.vella[inf & 64 ? 2 : (inf & 15) >= e.par ? 1 : 0])) { continue; }
      var q = m[v] || (m[v] = e.interval(v)); a[i] = Math.round(q.p10); b[i] = Math.round(q.p90);
    }
    return [g, a, b];
  }

  function metadades(e) {
    var error = String(e.error).replace('.', ','), dia = e.quan.slice(0, 10);
    var retall = e.imatges.map(function (i) { return i.nom + ': ' + (i.vella ? 'sense retallar (cap imatge de 20 dies o menys)' : (e.passat ? 'mapa dels 14 dies fins al ' : '') + i.data); }).join('; ');
    return [
      ['TITOL', 'Gruix de neu estimat, ' + dia + ' (BETA)'],
      ['ESTAT', 'BETA. Estimació a partir de les estacions, no una mesura.'],
      ['DATA_DEL_GRUIX', e.quan], ['IMATGE_DE_SATELLIT', retall],
      ['ERROR', 'Error mitjà en un punt: uns ' + error + ' cm, amb un gruix mitjà de ' + e.mitjaProva + ' cm (' + e.estacionsProva + ' estacions i ' + e.hivernsProva + ' hiverns que el càlcul no havia vist). Les bandes 2 i 3 donen el marge de cada punt.'],
      ['LIMITACIONS', 'No recull les acumulacions de vent. Cap estació per sobre de 2.700 m per comprovar-ho. La mida del píxel no és la precisió del mapa. No serveix per valorar el perill d\'allaus.'],
      ['VALORS', 'Centímetres. 0: sense neu o menys de 5 cm. -9999: fora del mapa o per sota de 1.000 m. Màxim: 400.'],
      ['LLICENCIA', 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/'],
      ['CITA', 'La neu en xifres, laneuenxifres.cat. Gruix de neu estimat, ' + dia + ' (BETA).'],
      ['FONTS', window.credit.text('xema smn mf s2 icgc', true)],
      ['METODE', 'https://laneuenxifres.cat/com-funciona.html#gruix-estimat'],
      ['SUMMARY_EN', 'BETA. Estimated snow depth in cm, not a measurement. Mean error at one point: about ' + e.error + ' cm. Bands 2 and 3: range holding 8 out of 10 measurements. 0: no snow or under 5 cm. -9999: no data. CC BY 4.0, laneuenxifres.cat']
    ];
  }

  function comprimeix(u8) {
    if (typeof CompressionStream === 'undefined') { return Promise.resolve(u8); }
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  function fes(e) {
    var W = e.w, H = e.h, B = bandes(e), trossos = [], l = e.limits, k = Math.PI / 180 * RADI;
    B.forEach(function (b) { for (var y = 0; y < H; y += FILES) { trossos.push(new Uint8Array(b.buffer, y * W * 2, Math.min(FILES, H - y) * W * 2)); } });
    var fets = [];
    return trossos.reduce(function (p, t) { return p.then(function () { return comprimeix(t); }).then(function (c) { fets.push(c); }); }, Promise.resolve()).then(function () {
      var y1 = mercY(l[1][0]) * RADI, y0 = mercY(l[0][0]) * RADI, x0 = l[0][1] * k, x1 = l[1][1] * k, M = metadades(e);
      var noms = ['Gruix estimat (cm)', 'Marge inferior (cm)', 'Marge superior (cm)'];
      var gdal = '<GDALMetadata>' + M.map(function (m) { return '<Item name="' + m[0] + '">' + xml(m[1]) + '</Item>'; }).join('') +
        noms.map(function (n, i) { return '<Item name="DESCRIPTION" sample="' + i + '" role="description">' + n + '</Item><Item name="UNITTYPE" sample="' + i + '" role="unittype">cm</Item>'; }).join('') + '</GDALMetadata>';
      var desc = M[0][1] + '. ' + M[1][1] + ' ' + M[4][1] + ' ' + M[7][1] + ' | ' + M[11][1];
      var on = [], pos = 8; fets.forEach(function (f) { on.push(pos); pos += f.length + (f.length & 1); });
      function txt(s) { var b = new TextEncoder().encode(s), u = new Uint8Array(b.length + 1); u.set(b); return u; }
      var S = 3, LL = 4, D = 12, A = 2;   // SHORT, LONG, DOUBLE, ASCII
      var tags = [[256, LL, [W]], [257, LL, [H]], [258, S, [16, 16, 16]], [259, S, [typeof CompressionStream === 'undefined' ? 1 : 8]], [262, S, [1]], [270, A, txt(desc)],
        [273, LL, on], [277, S, [3]], [278, LL, [FILES]], [279, LL, fets.map(function (f) { return f.length; })], [284, S, [2]], [305, A, txt('laneuenxifres.cat')],
        [306, A, txt(e.quan.slice(0, 10).replace(/-/g, ':') + ' ' + e.quan.slice(11, 16) + ':00')], [338, S, [0, 0]], [339, S, [2, 2, 2]], [33432, A, txt('La neu en xifres, laneuenxifres.cat. CC BY 4.0')],
        [33550, D, [(x1 - x0) / W, (y1 - y0) / H, 0]], [33922, D, [0, 0, 0, x0, y1, 0]], [34735, S, [1, 1, 0, 4, 1024, 0, 1, 1, 1025, 0, 1, 1, 3072, 0, 1, 3857, 3076, 0, 1, 9001]],
        [42112, A, txt(gdal)], [42113, A, txt(String(BUIT))]];
      var mida = { 2: 1, 3: 2, 4: 4, 12: 8 }, dir = pos, extra = dir + 2 + tags.length * 12 + 4, total = extra;
      tags.forEach(function (t) { var n = t[2].length * mida[t[1]]; if (n > 4) { total += n + (n & 1); } });
      var out = new Uint8Array(total), v = new DataView(out.buffer);
      v.setUint16(0, 0x4949, true); v.setUint16(2, 42, true); v.setUint32(4, dir, true);
      fets.forEach(function (f, i) { out.set(f, on[i]); });
      v.setUint16(dir, tags.length, true);
      tags.forEach(function (t, i) {
        var p = dir + 2 + i * 12, n = t[2].length * mida[t[1]], q = p + 8;
        v.setUint16(p, t[0], true); v.setUint16(p + 2, t[1], true); v.setUint32(p + 4, t[2].length, true);
        if (n > 4) { v.setUint32(p + 8, extra, true); q = extra; extra += n + (n & 1); }
        for (var j = 0; j < t[2].length; j++, q += mida[t[1]]) {
          if (t[1] === 2) { out[q] = t[2][j]; } else if (t[1] === 3) { v.setUint16(q, t[2][j], true); } else if (t[1] === 4) { v.setUint32(q, t[2][j], true); } else { v.setFloat64(q, t[2][j], true); }
        }
      });
      return out;
    });
  }

  function baixa(e) {
    return fes(e).then(function (u) {
      var a = document.createElement('a'), url = URL.createObjectURL(new Blob([u], { type: 'image/tiff' }));
      a.href = url; a.download = 'gruix-neu-estimat-beta-' + (e.andorra ? 'andorra-' : '') + e.quan.slice(0, 10) + '.tif';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    });
  }
  arrel.GruixGeotiff = { fes: fes, baixa: baixa };
})(typeof window !== 'undefined' ? window : this);
