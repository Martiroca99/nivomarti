// La conclusió de cada gràfic de la portada, amb la data, en una frase a sobre (.g-diu).
// Aquí només hi ha les paraules, en els tres idiomes (frases senceres: per això els paràgrafs porten translate="no").
// Les xifres arriben fetes d'index.html, amb les mateixes regles que les targetes i el resum: no se'n calcula cap de nova.
// Prova: node .github/scripts/prova_grafics_diu.js
(function (w) {
  var MESOS = {
    ca: ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'],
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  var NB = '\u00a0';
  function maj(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  // «el 15 de desembre» («l'11 de gener»), amb l'any si cal
  function el(l, iso, any) {
    var p = iso.split('-'), d = Number(p[2]), m = MESOS[l][Number(p[1]) - 1];
    if (l === 'ca') { return (d === 1 || d === 11 ? "l'" : 'el ') + d + NB + m + (any ? ' de ' + p[0] : ''); }
    if (l === 'es') { return 'el ' + d + NB + 'de ' + m + (any ? ' de ' + p[0] : ''); }
    return 'on ' + d + NB + m + (any ? ' ' + p[0] : '');
  }
  // Entre les xifres tal com s'escriuen: qui les resti ha de trobar el mateix
  function dif(b, a) { return Math.round(b) - Math.round(a); }
  // L'altitud més baixa que s'analitza: 1.000 m, menys a la pàgina d'Andorra (scripts/regions.py hi posa la seva)
  function terra() { return w.cotaBaixa || 1000; }
  // Cada funció rep les dades (o) i com s'escriuen els números (n), i torna la frase; el que va entre asteriscs surt destacat
  var T = {
    ca: {
      km: function (k, n) { return k > 0 && k < 1 ? "menys d'1" + NB + 'km²' : n(k) + NB + 'km²'; },
      sup: function (o, n, e, k) {
        if (!o.enCurs) { return 'Temporada ' + o.temp + ': el màxim va ser de *' + k(o.max.km) + '*, ' + e(o.max.data, true) + '.'; }
        if (o.cec) { return maj(e(o.data)) + ' no es veia el *' + n(o.cec) + NB + '%* de la zona: els *' + k(o.km) + '* de neu són una estimació i no es comparen amb els altres dies.'; }
        var t = maj(e(o.data)) + (o.km > 0 ? ' hi havia *' + k(o.km) + '* de neu' : ' *no hi havia neu*');
        if (o.ant) { var v = dif(o.km, o.ant.km); t += !v ? (o.km > 0 ? ', gairebé la mateixa que ' : ', ni tampoc ') + e(o.ant.data) : ', *' + k(Math.abs(v)) + (v < 0 ? ' menys' : ' més') + '* que ' + e(o.ant.data); }
        return t + '.' + (o.max.data === o.data ? (o.km > 0 ? ' És el màxim de la temporada fins ara.' : '') : ' El màxim de la temporada, fins ara: ' + k(o.max.km) + ', ' + e(o.max.data) + '.');
      },
      cota: function (o, n, e) {
        if (!o.enCurs) { return 'Temporada ' + o.temp + ': la cota més baixa va ser ' + (o.min.baix ? 'de *' + n(terra()) + NB + 'm o menys*' : 'cap als *' + n(o.min.cota) + NB + 'm*') + ', ' + e(o.min.data, true) + '.'; }
        var alt = function (c) { return c.baix ? n(terra()) + NB + 'm o menys' : n(c.cota) + NB + 'm'; };
        if (o.cec) { return maj(e(o.data)) + ' no es veia el *' + n(o.cec) + NB + '%* de la zona: ' + (o.motiu ? 'amb el terreny que es veia no es pot dir cap cota de neu.' : 'la cota de neu, *' + alt(o) + '*, és només la del terreny que es veia.'); }
        if (!o.motiu) { return maj(e(o.data)) + (o.baix ? ', la neu cobria més de la meitat del terreny *ja des dels ' + n(terra()) + NB + 'm*.' : ', la neu cobria més de la meitat del terreny a partir dels *' + n(o.cota) + NB + 'm*.'); }
        return maj(e(o.data)) + (o.fins ? ' *no hi havia una cota de neu clara*: la neu no cobria més de la meitat del terreny fins als ' + n(o.fins) + NB + 'm' : ' *no hi havia cota de neu*: ' + { gairebe: 'gairebé no hi havia neu', mai: 'la neu no cobria la meitat del terreny a cap altitud', clapes: 'la neu només cobria la meitat del terreny en algunes altituds' }[o.motiu]) + '.' +
          (o.ultima ? " L'última que es va poder mesurar: " + alt(o.ultima) + ', ' + e(o.ultima.data) + '.' : '');
      },
      perfil: function (o, n, e) {
        var d = maj(e(o.data, o.any));
        if (!(o.max && o.max.pct >= 0.5)) { return d + ' *no es veia neu* a cap altitud.'; }
        if (o.meitat != null && o.meitat <= terra()) { return d + ' la neu cobria més de la meitat del terreny *a totes les altituds*.'; }
        if (o.meitat != null && o.inici != null && o.meitat <= o.inici) { return d + ' la neu cobria més de la meitat del terreny a partir dels *' + n(o.meitat) + NB + 'm*.'; }
        if (o.meitat != null && o.inici == null) { return d + ' només hi havia clapes de neu, excepte a partir dels *' + n(o.meitat) + NB + 'm*, on cobria més de la meitat del terreny.'; }
        var com = o.inici == null ? 'només hi havia clapes de neu' : o.inici <= terra() ? 'hi havia neu *des dels ' + n(terra()) + NB + "m*, l'altitud més baixa que s'analitza" + (o.meitat != null ? ',' : '') : 'la neu començava cap als *' + n(o.inici) + NB + 'm*';
        return d + ' ' + com + (o.meitat != null ? ' i, a partir dels *' + n(o.meitat) + NB + 'm*, cobria més de la meitat del terreny.' : '. On més n\'hi havia era a ' + n(o.max.a) + '–' + n(o.max.b) + NB + 'm: ' + n(o.max.pct) + NB + '% del terreny.') +
          (o.n != null && o.s != null && o.n !== o.s ? ' A les obagues (nord) començava a ' + n(o.n) + NB + 'm; a les solanes (sud), a ' + n(o.s) + NB + 'm.' : '');
      },
      est: function (o, n, e) { return maj(e(o.data, o.any)) + ", a l'altitud de l'estació " + o.est + (o.pct < 0.5 ? ', el satèl·lit *no veia neu*' : ', el satèl·lit veia neu al *' + n(o.pct) + NB + '%* del terreny') + " i l'estació en mesurava *" + n(o.cm) + NB + 'cm*.'; },
      comp: function (o, n, e, k) {
        var v = dif(o.b.km, o.a.km);
        var d = function (x) { return e(x.data, o.any).replace(/^el /, 'del ').replace(/^l'/, 'de l\''); }, res = ': *' + (!v ? 'gairebé la mateixa' : k(Math.abs(v)) + (v < 0 ? ' menys' : ' més')) + '*.';
        // Un mapa setmanal porta observacions de 14 dies: no és la neu d'aquell dia
        if (o.a.setm && (o.a.km || o.b.km)) { return (o.nom ? o.nom + '. ' : '') + 'Al mapa setmanal ' + d(o.a) + ' hi ha ' + k(o.a.km) + ' de neu; ' + (o.b.setm ? 'al ' : 'a la imatge ') + d(o.b) + ', ' + k(o.b.km) + res; }
        return (o.nom ? o.nom + '. ' : '') + maj(e(o.a.data, o.any)) + (!o.a.km && !o.b.km ? ' no hi havia neu, ni tampoc ' + e(o.b.data, o.any) + '.' : ' hi havia ' + k(o.a.km) + ' de neu; ' + e(o.b.data, o.any) + ', ' + k(o.b.km) + res) +
          (o.nova ? ' ' + maj(e(o.nova.data, o.any)) + ' n\'hi havia *' + k(o.nova.km) + '*.' : '');
      }
    },
    es: {
      km: function (k, n) { return k > 0 && k < 1 ? 'menos de 1' + NB + 'km²' : n(k) + NB + 'km²'; },
      sup: function (o, n, e, k) {
        if (!o.enCurs) { return 'Temporada ' + o.temp + ': el máximo fue de *' + k(o.max.km) + '*, ' + e(o.max.data, true) + '.'; }
        if (o.cec) { return maj(e(o.data)) + ' no se veía el *' + n(o.cec) + NB + '%* de la zona: los *' + k(o.km) + '* de nieve son una estimación y no se comparan con los otros días.'; }
        var t = maj(e(o.data)) + (o.km > 0 ? ' había *' + k(o.km) + '* de nieve' : ' *no había nieve*');
        if (o.ant) { var v = dif(o.km, o.ant.km); t += !v ? (o.km > 0 ? ', casi la misma que ' : ', ni tampoco ') + e(o.ant.data) : ', *' + k(Math.abs(v)) + (v < 0 ? ' menos' : ' más') + '* que ' + e(o.ant.data); }
        return t + '.' + (o.max.data === o.data ? (o.km > 0 ? ' Es el máximo de la temporada hasta ahora.' : '') : ' El máximo de la temporada, hasta ahora: ' + k(o.max.km) + ', ' + e(o.max.data) + '.');
      },
      cota: function (o, n, e) {
        if (!o.enCurs) { return 'Temporada ' + o.temp + ': la cota más baja estuvo ' + (o.min.baix ? 'a *' + n(terra()) + NB + 'm o menos*' : 'hacia los *' + n(o.min.cota) + NB + 'm*') + ', ' + e(o.min.data, true) + '.'; }
        var alt = function (c) { return c.baix ? n(terra()) + NB + 'm o menos' : n(c.cota) + NB + 'm'; };
        if (o.cec) { return maj(e(o.data)) + ' no se veía el *' + n(o.cec) + NB + '%* de la zona: ' + (o.motiu ? 'con el terreno que se veía no se puede dar ninguna cota de nieve.' : 'la cota de nieve, *' + alt(o) + '*, es solo la del terreno que se veía.'); }
        if (!o.motiu) { return maj(e(o.data)) + (o.baix ? ', la nieve cubría más de la mitad del terreno *ya desde los ' + n(terra()) + NB + 'm*.' : ', la nieve cubría más de la mitad del terreno a partir de los *' + n(o.cota) + NB + 'm*.'); }
        return maj(e(o.data)) + (o.fins ? ' *no había una cota de nieve clara*: la nieve no cubría más de la mitad del terreno hasta los ' + n(o.fins) + NB + 'm' : ' *no había cota de nieve*: ' + { gairebe: 'casi no había nieve', mai: 'la nieve no cubría la mitad del terreno a ninguna altitud', clapes: 'la nieve solo cubría la mitad del terreno en algunas altitudes' }[o.motiu]) + '.' +
          (o.ultima ? ' La última que se pudo medir: ' + alt(o.ultima) + ', ' + e(o.ultima.data) + '.' : '');
      },
      perfil: function (o, n, e) {
        var d = maj(e(o.data, o.any));
        if (!(o.max && o.max.pct >= 0.5)) { return d + ' *no se veía nieve* a ninguna altitud.'; }
        if (o.meitat != null && o.meitat <= terra()) { return d + ' la nieve cubría más de la mitad del terreno *a todas las altitudes*.'; }
        if (o.meitat != null && o.inici != null && o.meitat <= o.inici) { return d + ' la nieve cubría más de la mitad del terreno a partir de los *' + n(o.meitat) + NB + 'm*.'; }
        if (o.meitat != null && o.inici == null) { return d + ' solo había manchas de nieve, salvo a partir de los *' + n(o.meitat) + NB + 'm*, donde cubría más de la mitad del terreno.'; }
        var com = o.inici == null ? 'solo había manchas de nieve' : o.inici <= terra() ? 'había nieve *desde los ' + n(terra()) + NB + 'm*, la altitud más baja que se analiza' + (o.meitat != null ? ',' : '') : 'la nieve empezaba hacia los *' + n(o.inici) + NB + 'm*';
        return d + ' ' + com + (o.meitat != null ? ' y, a partir de los *' + n(o.meitat) + NB + 'm*, cubría más de la mitad del terreno.' : '. Donde más había era a ' + n(o.max.a) + '–' + n(o.max.b) + NB + 'm: ' + n(o.max.pct) + NB + '% del terreno.') +
          (o.n != null && o.s != null && o.n !== o.s ? ' En las umbrías (norte) empezaba a ' + n(o.n) + NB + 'm; en las solanas (sur), a ' + n(o.s) + NB + 'm.' : '');
      },
      est: function (o, n, e) { return maj(e(o.data, o.any)) + ', a la altitud de la estación ' + o.est + (o.pct < 0.5 ? ', el satélite *no veía nieve*' : ', el satélite veía nieve en el *' + n(o.pct) + NB + '%* del terreno') + ' y la estación medía *' + n(o.cm) + NB + 'cm*.'; },
      comp: function (o, n, e, k) {
        var v = dif(o.b.km, o.a.km);
        var d = function (x) { return 'd' + e(x.data, o.any); }, res = ': *' + (!v ? 'casi la misma' : k(Math.abs(v)) + (v < 0 ? ' menos' : ' más')) + '*.';
        if (o.a.setm && (o.a.km || o.b.km)) { return (o.nom ? o.nom + '. ' : '') + 'En el mapa semanal ' + d(o.a) + ' hay ' + k(o.a.km) + ' de nieve; en ' + (o.b.setm ? 'el ' : 'la imagen ') + d(o.b) + ', ' + k(o.b.km) + res; }
        return (o.nom ? o.nom + '. ' : '') + maj(e(o.a.data, o.any)) + (!o.a.km && !o.b.km ? ' no había nieve, ni tampoco ' + e(o.b.data, o.any) + '.' : ' había ' + k(o.a.km) + ' de nieve; ' + e(o.b.data, o.any) + ', ' + k(o.b.km) + res) +
          (o.nova ? ' ' + maj(e(o.nova.data, o.any)) + ' había *' + k(o.nova.km) + '*.' : '');
      }
    },
    en: {
      km: function (k, n) { return k > 0 && k < 1 ? 'less than 1' + NB + 'km²' : n(k) + NB + 'km²'; },
      sup: function (o, n, e, k) {
        if (!o.enCurs) { return o.temp + ' season: the maximum was *' + k(o.max.km) + '*, ' + e(o.max.data, true) + '.'; }
        if (o.cec) { return maj(e(o.data)) + ', *' + n(o.cec) + NB + '%* of the zone could not be seen: the *' + k(o.km) + '* of snow are an estimate and are not compared with the other days.'; }
        var t = maj(e(o.data)) + (o.km > 0 ? (o.km < 1 ? ' there was *' : ' there were *') + k(o.km) + '* of snow' : ' *there was no snow*');
        if (o.ant) { var v = dif(o.km, o.ant.km); t += !v ? (o.km > 0 ? ', almost the same as ' : ', nor ') + e(o.ant.data) : ', *' + k(Math.abs(v)) + (v < 0 ? ' less' : ' more') + '* than ' + e(o.ant.data); }
        return t + '.' + (o.max.data === o.data ? (o.km > 0 ? ' This is the season maximum so far.' : '') : ' Season maximum so far: ' + k(o.max.km) + ', ' + e(o.max.data) + '.');
      },
      cota: function (o, n, e) {
        if (!o.enCurs) { return o.temp + ' season: the lowest snow line was ' + (o.min.baix ? 'at *' + n(terra()) + NB + 'm or below*' : 'around *' + n(o.min.cota) + NB + 'm*') + ', ' + e(o.min.data, true) + '.'; }
        var alt = function (c) { return c.baix ? n(terra()) + NB + 'm or below' : n(c.cota) + NB + 'm'; };
        if (o.cec) { return maj(e(o.data)) + ', *' + n(o.cec) + NB + '%* of the zone could not be seen: ' + (o.motiu ? 'the ground that was visible gives no snow line.' : 'the snow line, *' + alt(o) + '*, is only that of the ground that was visible.'); }
        if (!o.motiu) { return maj(e(o.data)) + (o.baix ? ', snow covered more than half of the terrain *from ' + n(terra()) + NB + 'm upwards*.' : ', snow covered more than half of the terrain above *' + n(o.cota) + NB + 'm*.'); }
        return maj(e(o.data)) + (o.fins ? ' *there was no clear snow line*: snow did not cover more than half of the terrain below ' + n(o.fins) + NB + 'm' : ' *there was no snow line*: ' + { gairebe: 'there was almost no snow', mai: 'snow did not cover half of the terrain at any altitude', clapes: 'snow covered half of the terrain only at some altitudes' }[o.motiu]) + '.' +
          (o.ultima ? ' The last one that could be measured: ' + alt(o.ultima) + ', ' + e(o.ultima.data) + '.' : '');
      },
      perfil: function (o, n, e) {
        var d = maj(e(o.data, o.any));
        if (!(o.max && o.max.pct >= 0.5)) { return d + ' *no snow was seen* at any altitude.'; }
        if (o.meitat != null && o.meitat <= terra()) { return d + ' snow covered more than half of the terrain *at every altitude*.'; }
        if (o.meitat != null && o.inici != null && o.meitat <= o.inici) { return d + ' snow covered more than half of the terrain above *' + n(o.meitat) + NB + 'm*.'; }
        if (o.meitat != null && o.inici == null) { return d + ' there were only patches of snow, except above *' + n(o.meitat) + NB + 'm*, where it covered more than half of the terrain.'; }
        var com = o.inici == null ? 'there were only patches of snow' : o.inici <= terra() ? 'there was snow *from ' + n(terra()) + NB + 'm*, the lowest altitude analysed' + (o.meitat != null ? ',' : '') : 'snow started at around *' + n(o.inici) + NB + 'm*';
        return d + ' ' + com + (o.meitat != null ? ' and, from *' + n(o.meitat) + NB + 'm* upwards, it covered more than half of the terrain.' : '. There was most at ' + n(o.max.a) + '–' + n(o.max.b) + NB + 'm: ' + n(o.max.pct) + NB + '% of the terrain.') +
          (o.n != null && o.s != null && o.n !== o.s ? ' On north-facing slopes it started at ' + n(o.n) + NB + 'm; on south-facing slopes, at ' + n(o.s) + NB + 'm.' : '');
      },
      est: function (o, n, e) { return maj(e(o.data, o.any)) + ', at the altitude of the ' + o.est + ' station, the satellite saw ' + (o.pct < 0.5 ? '*no snow*' : 'snow on *' + n(o.pct) + NB + '%* of the terrain') + ' and the station measured *' + n(o.cm) + NB + 'cm*.'; },
      comp: function (o, n, e, k) {
        var v = dif(o.b.km, o.a.km);
        var d = function (x) { return e(x.data, o.any).replace(/^on /, 'of '); }, res = ': *' + (!v ? 'almost the same' : k(Math.abs(v)) + (v < 0 ? ' less' : ' more')) + '*.';
        if (o.a.setm && (o.a.km || o.b.km)) { return (o.nom ? o.nom + '. ' : '') + 'The weekly map ' + d(o.a) + ' shows ' + k(o.a.km) + ' of snow; the ' + (o.b.setm ? 'one ' : 'image ') + d(o.b) + ', ' + k(o.b.km) + res; }
        return (o.nom ? o.nom + '. ' : '') + maj(e(o.a.data, o.any)) + (!o.a.km && !o.b.km ? ' there was no snow, nor ' + e(o.b.data, o.any) + '.' : (o.a.km > 0 && o.a.km < 1 ? ' there was ' : ' there were ') + k(o.a.km) + ' of snow; ' + e(o.b.data, o.any) + ', ' + k(o.b.km) + res) +
          (o.nova ? ' ' + maj(e(o.nova.data, o.any)) + (o.nova.km < 1 ? ' there was *' : ' there were *') + k(o.nova.km) + '*.' : '');
      }
    }
  };
  function frase(que, o, l, n) {
    var L = T[l] ? l : 'ca';
    return T[L][que](o, n, function (d, any) { return el(L, d, any); }, function (k) { return T[L].km(k, n); });
  }
  // Escriu la frase al paràgraf #diu-<que>; sense dades (o = null), el paràgraf s'amaga: val més res que una frase buida
  function posa(que, o, n) {
    var p = document.getElementById('diu-' + que); if (!p) { return; }
    p.hidden = !o; if (!o) { p.textContent = ''; p.$t = null; return; }
    var t = frase(que, o, (document.documentElement.lang || 'ca').slice(0, 2), n);
    if (p.$t === t) { return; }
    p.$t = t; p.textContent = '';
    t.split('*').forEach(function (x, i) { if (!x) { return; } if (i % 2) { var b = document.createElement('b'); b.textContent = x; p.appendChild(b); } else { p.appendChild(document.createTextNode(x)); } });
  }
  w.diuGrafic = { frase: frase, posa: posa };
})(typeof window !== 'undefined' ? window : globalThis);
