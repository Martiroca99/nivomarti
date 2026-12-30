// Mode sortida sense cobertura.
// 1) A muntanya.html: «Desa per anar sense cobertura» a la fitxa d'un lloc i a «Planifica la sortida».
//    Es desa una còpia de les dades (localStorage 'sortides') i es baixen a la memòria cau 'sortides'
//    la pàgina sortida.html, els seus fitxers, el relleu de 30 m, la capa de neu i el mapa topogràfic
//    de l'ICGC (z 11-15) de la zona. El service worker (sw.js) els serveix quan no hi ha xarxa.
// 2) A sortida.html: la llista de sortides desades i, per a cadascuna, el mapa, les xifres del dia que
//    es va desar i «On soc» amb el GPS del mòbil (funciona sense cobertura).
(function () {
  'use strict';
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var CLAU = 'sortides', CAU = 'sortides', MAX = 8;
  var TOPO = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/topografic/MON3857NW/{z}/{x}/{y}.png';
  var ZMIN = 11, ZMAX = 15, MAX_TESSEL = 900;
  var COLORS = { neu: '#1d4ed8', clapes: '#93c5fd', sense: '#b08560', nuvol: '#f4d561', fora: '#8a94a6' };
  var NOMS = { neu: 'neu', clapes: 'clapes de neu', sense: 'sense neu', nuvol: 'núvol (no se sap)', fora: 'fora de l\'àrea' };
  var CODI = ['neu', 'clapes', 'sense', 'nuvol', 'fora'];
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function km(m) { return m >= 10000 ? nf(m / 1000, 1) : nf(m / 1000, 2).replace(/0$/, ''); }
  function dataCat(iso) { var p = String(iso).slice(0, 10).split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1]; }
  function dataHora(iso) {
    var d = new Date(iso);
    return d.getDate() + ' ' + MESOS[d.getMonth()] + ' a les ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function dist(a, b) {
    var r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r;
    return Math.sqrt(x * x + y * y) * 6371000;
  }
  function llegeix() { try { return JSON.parse(localStorage.getItem(CLAU)) || []; } catch (e) { return []; } }
  function escriu(l) { localStorage.setItem(CLAU, JSON.stringify(l)); }
  function avuiISO() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }); }
  function abs(u) { return new URL(u, document.baseURI).href; }
  // Sense identificadors ni els plecs «Més detalls» que comu.js posa al mòbil (desats, ja no obririen res i el text quedaria tallat)
  function senseIds(h) { return String(h || '').replace(/<details class="plec pl-mes"[\s\S]*?<\/details>/g, '').replace(/ ?\bpl-tallat\b/g, '').replace(/\s(id|aria-labelledby|for)="[^"]*"/g, ''); }

  // =================== QUÈ CAL BAIXAR ===================
  function tessel(lat, lon, z) {
    var n = Math.pow(2, z), r = lat * Math.PI / 180;
    return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
  }
  function tesselles(b) {   // b = [[sud, oest], [nord, est]]
    var out = [];
    for (var z = ZMIN; z <= ZMAX; z++) {
      var a = tessel(b[1][0], b[0][1], z), c = tessel(b[0][0], b[1][1], z), capa = [];
      for (var x = a[0]; x <= c[0]; x++) { for (var y = a[1]; y <= c[1]; y++) { capa.push(TOPO.replace('{z}', z).replace('{x}', x).replace('{y}', y)); } }
      if (out.length + capa.length > MAX_TESSEL) { break; }   // ruta molt llarga: sense el nivell més detallat
      out = out.concat(capa);
    }
    return out;
  }
  function amplia(b, m) {   // marge en metres
    var dl = m / 111320, dn = m / (111320 * Math.cos((b[0][0] + b[1][0]) / 2 * Math.PI / 180));
    return [[b[0][0] - dl, b[0][1] - dn], [b[1][0] + dl, b[1][1] + dn]];
  }
  function talla(a, b) { return !(a[1][0] < b[0][0] || a[0][0] > b[1][0] || a[1][1] < b[0][1] || a[0][1] > b[1][1]); }

  // La pàgina pot haver quedat oberta mentre es publicava una imatge nova: els fitxers del mapa es diuen igual, i es desaria la neu
  // nova amb la data vella. Es mira amb l'actual.json d'ara mateix («reload»: ni el de la memòria cau de l'app); si no arriba, es continua.
  // I si és el mapa amb la imatge nova de l'est, que és de dues dates, es desa la de cada zona (punt.js)
  function comprovaImatge(e) {
    if (!e.mapa) { return Promise.resolve(); }
    var ver = function (m) { return m && (m.v || m.data); };
    return fetch('dades/actual.json', { cache: 'reload' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (a) {
      if (!a || !a.mapa || ver(a.mapa) === ver(e.mapa)) { return; }
      if (!a.est || !a.est.mapa || ver(a.est.mapa) !== ver(e.mapa)) { throw new Error('imatge'); }
      var d = {}; Object.keys(a.est.zones || {}).forEach(function (z) { d[z] = a.est.zones[z].data || a.est.data; });
      e.mapa = Object.assign({}, e.mapa, { base: a.mapa.data, datesZona: d });
    });
  }
  function recursos(e) {
    var b = e.bbox, urls = [], v = '?v=' + encodeURIComponent(e.mapa ? e.mapa.v || e.mapa.data : '');
    var pagina = (document.documentElement.lang && document.documentElement.lang !== 'ca' ? document.documentElement.lang + '/' : '') + 'sortida.html';
    urls.push(abs(pagina), abs('dades/actual.json'), abs('dades/zones.geojson'), abs('dades/relleu/index.json'));
    if (e.mapa && e.mapa.capes) {
      urls.push(abs(e.mapa.capes.neu + v));
      (e.mapa.capes.neu_parts || []).forEach(function (p) { if (talla(p.limits, b)) { urls.push(abs(p.fitxer + v)); } });
    }
    return Promise.all([
      fetch('dades/relleu/index.json').then(function (r) { return r.json(); }).catch(function () { return null; }),
      fetch(pagina).then(function (r) { return r.text(); }).catch(function () { return ''; })
    ]).then(function (r) {
      var idx = r[0];
      if (idx) {
        var P = idx.peca;
        var x0 = Math.floor((b[0][1] - idx.oest) / idx.pas_lon / P), x1 = Math.floor((b[1][1] - idx.oest) / idx.pas_lon / P);
        var y0 = Math.floor((idx.nord - b[1][0]) / idx.pas_lat / P), y1 = Math.floor((idx.nord - b[0][0]) / idx.pas_lat / P);
        for (var y = y0; y <= y1; y++) { for (var x = x0; x <= x1; x++) { if (idx.peces.indexOf(y + '_' + x) >= 0) { urls.push(abs('dades/relleu/r_' + y + '_' + x + '.webp')); } } }
      }
      // Tot el que carrega sortida.html (CSS, scripts, icones, traduccions)
      if (r[1]) {
        var doc = new DOMParser().parseFromString(r[1], 'text/html'), base = new URL(pagina, document.baseURI).href;
        var bel = doc.querySelector('base[href]'); if (bel) { base = new URL(bel.getAttribute('href'), base).href; }
        doc.querySelectorAll('script[src], link[rel="stylesheet"][href], link[rel="icon"][href], link[rel="manifest"][href]').forEach(function (el) {
          var u = new URL(el.getAttribute('src') || el.getAttribute('href'), base);
          if (u.origin === location.origin) { urls.push(u.href); }
        });
      }
      urls = urls.concat(tesselles(amplia(b, 1500)));
      return urls.filter(function (u, i) { return urls.indexOf(u) === i; });
    });
  }

  function baixa(urls, progres) {
    if (!('caches' in window)) { return Promise.reject(new Error('caches')); }
    return caches.open(CAU).then(function (c) {
      var i = 0, fets = 0, errors = 0, ple = false, falten = false;
      function una() {
        if (i >= urls.length) { return Promise.resolve(); }
        var u = urls[i++];
        return c.match(u).then(function (ja) {
          if (ja && !/\.(json|geojson|html)$/.test(u)) { return; }   // les dades i la pàgina, sempre les d'ara (l'adreça no canvia)
          var ext = u.indexOf(location.origin) !== 0;
          return fetch(u, { mode: ext ? 'cors' : 'same-origin', cache: 'no-cache' })
            .catch(function () { return ext ? fetch(u, { mode: 'no-cors' }) : null; })
            .then(function (r) { if (r && (r.ok || r.type === 'opaque')) { return c.put(u, r); } if (ja) { return; } errors++; if (/\/dades\/|sortida\.html$/.test(u) && !ext) { falten = true; } });
        }).catch(function (e) { errors++; if (e && e.name === 'QuotaExceededError') { ple = true; } }).then(function () { fets++; if (progres) { progres(fets, urls.length); } return una(); });
      }
      return Promise.all([una(), una(), una(), una(), una(), una()]).then(function () {
        // Sense espai o sense la pàgina, la neu o el relleu, la sortida no serviria sense cobertura: no es dona per desada
        if (ple || falten) { return neteja(llegeix()).catch(function () {}).then(function () { throw new Error(ple ? 'espai' : 'falten'); }); }
        return errors;
      });
    });
  }

  // Esborra de la memòria cau el que ja no fa servir cap sortida
  function neteja(llista) {
    if (!('caches' in window)) { return Promise.resolve(); }
    var calen = {};
    llista.forEach(function (e) { (e.urls || []).forEach(function (u) { calen[u] = 1; }); });
    return caches.open(CAU).then(function (c) {
      return c.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return !calen[k.url]; }).map(function (k) { return c.delete(k); })); });
    });
  }

  // La mateixa sortida (se substitueix en tornar-la a desar): mateix nom i mateix lloc o traça. «Ruta dibuixada» es diu igual a totes
  function mateixa(x, e) {
    if (x.tipus !== e.tipus || (x.base || x.nom) !== e.nom) { return false; }
    if (e.tipus !== 'ruta') { return x.lat == null || dist([x.lat, x.lon], [e.lat, e.lon]) < 30; }
    var a = x.punts, b = e.punts; if (!a || !b) { return true; }
    var k = a.length - 1, l = b.length - 1;
    return dist(a[0], b[0]) < 50 && dist(a[k], b[l]) < 50 && Math.abs(a[k][5] - b[l][5]) < 50 && dist(a[k >> 1], b[l >> 1]) < 50;
  }
  function desa(e, boto) {
    var text = boto.textContent;
    boto.disabled = true;
    boto.textContent = 'Preparant…';
    // Sense connexió no es pot baixar el mapa: no ho donem per desat
    if (navigator.onLine === false) { boto.textContent = text; boto.disabled = false; avis(boto, -1); return Promise.resolve(); }
    e.id = e.id || (e.tipus + '-' + Date.now().toString(36));
    e.desat = new Date().toISOString();
    if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(function () {}); }
    return comprovaImatge(e).then(function () { return recursos(e); }).then(function (urls) {
      e.urls = urls;
      return baixa(urls, function (f, t) { boto.textContent = 'Desant el mapa… ' + Math.round(100 * f / t) + '\u00a0%'; });
    }).then(function (errors) {
      var l = llegeix(), vella = l.filter(function (x) { return mateixa(x, e); })[0], nom = e.nom;
      l = l.filter(function (x) { return !mateixa(x, e); });
      e.base = nom;
      if (vella) { e.nom = vella.nom; }
      else { for (var n = 2; l.some(function (x) { return x.nom === e.nom; }); n++) { e.nom = nom + ' ' + n; } }
      l.unshift(e);
      var fora = l.slice(MAX);
      l = l.slice(0, MAX);
      try { escriu(l); } catch (err) { throw new Error('espai'); }
      if (fora.length) { neteja(l); }
      boto.textContent = '✓ Desada';
      avis(boto, errors);
    }).catch(function (err) {
      boto.textContent = text;
      boto.disabled = false;
      avis(boto, -1, err && err.message);
    });
  }
  function avis(boto, errors, motiu) {
    var p = boto.parentNode.parentNode.querySelector('.sortida-avis') || document.createElement('p');
    p.className = 'sortida-avis';
    if (errors < 0) {
      p.innerHTML = motiu === 'espai' ? '<span>No hi ha prou espai per desar-la. Esborra alguna sortida antiga a</span> <a href="sortida.html">Les meves sortides</a>.'
        : motiu === 'imatge' ? '<span>S\'ha publicat una imatge nova mentre tenies la pàgina oberta. Torna a carregar la pàgina i desa la sortida.</span>'
        : '<span>No s\'ha pogut desar. Torna-ho a provar amb connexió.</span>';
    } else {
      p.innerHTML = '<span>Desada. Per veure-la sense cobertura, ves a</span> <a href="sortida.html">Les meves sortides</a>.' +
        (errors > 0 ? ' <span>Alguns trossos del mapa no s\'han pogut baixar.</span>' : '');
    }
    boto.parentNode.parentNode.insertBefore(p, boto.parentNode.nextSibling);
  }

  // =================== A MUNTANYA: BOTONS PER DESAR ===================
  function xifres(sel) {
    return Array.prototype.map.call(document.querySelectorAll(sel + ' .xifra'), function (x) {
      // Sense els botons de dins (no hi farien res) i amb els salts de línia com a espais: si no, les frases quedarien enganxades
      function t(c) {
        var e = x.querySelector(c); if (!e) { return ''; }
        e = e.cloneNode(true);
        e.querySelectorAll('button, br').forEach(function (n) { n.replaceWith(' '); });
        return e.textContent.replace(/[ \t\n]+/g, ' ').trim();
      }
      return [t('.etiqueta'), t('.valor'), t('.detall')].concat(x.getAttribute('data-salta') === 'f-bpa' ? ['bpa'] : []);
    });
  }
  function botoDesa(despres, id, fn) {
    var ref = document.querySelector(despres); if (!ref || $(id)) { return; }
    var d = document.createElement('div');
    d.className = 'sortida-desa';
    d.innerHTML = '<button type="button" class="m-comparteix sortida-boto" id="' + id + '">📥 Desa per anar sense cobertura</button>' +
      '<a class="sortida-llista" href="sortida.html">Les meves sortides →</a>';
    // A la fitxa, amb la resta de botons del capçal (racó, enllaç, imatge): una sola filera d'accions
    var fila = ref.querySelector && ref.querySelector('.m-cap-botons');
    if (fila) { d.classList.add('a-fila'); fila.appendChild(d); } else { ref.parentNode.insertBefore(d, ref.nextSibling); }
    $(id).addEventListener('click', function () { fn(this); });
  }
  function desaLloc(boto) {
    var ll = window.llocMuntanya && window.llocMuntanya(); if (!ll) { return; }
    var b = amplia([[ll.lat, ll.lon], [ll.lat, ll.lon]], 2500);
    var zona = ll.av && ll.av.zona && ll.av.zona.nom, bd = document.querySelector('.as-dia[aria-checked="true"]');
    var e = {
      v: 2, tipus: 'lloc', nom: ll.tipus === 'punt' ? $('f-nom').textContent : ll.nom, lat: ll.lat, lon: ll.lon, alt: ll.alt, bbox: b,
      mapa: window.mapaMuntanya && window.mapaMuntanya(), sub: $('f-sub').textContent, pct: $('f-pct').textContent, frase: $('f-frase').textContent,
      explica: $('f-explica').textContent
    }, text = boto.textContent;
    boto.disabled = true; boto.textContent = 'Preparant…';
    // Fins quin dia val el butlletí que es desa: passat aquell dia, sortida.html no n'ensenya el grau. El gruix i el butlletí
    // encara poden estar arribant: s'esperen (com a molt 6 s), perquè no es desi un «…» per sempre
    Promise.all([finsBpa(zona, bd ? Number(bd.getAttribute('data-k')) || 0 : 0), esperaXifres()]).then(function (r) {
      if (window.llocMuntanya() !== ll) { return; }   // mentrestant s'ha obert un altre lloc (i el botó torna a ser el d'aquell)
      var hiEs = $('f-bpa') && !carregant('k-bpa');
      e.xifres = xifres('#fitxa').map(function (x) { return x[1] === '…' ? [x[0], '–', 'No s\'han pogut obtenir les dades'].concat(x.slice(3)) : x; });
      e.bpa = hiEs ? senseIds($('f-bpa').innerHTML) : '';
      e.bpaFins = hiEs && $('f-bpa').querySelector('.bpa-grau') ? r[0] : null;
      boto.disabled = false; boto.textContent = text; desa(e, boto);
    });
  }
  function carregant(id) { return !!$(id) && $(id).textContent.trim() === '…'; }
  function esperaXifres() {
    var fi = Date.now() + 6000;
    return new Promise(function (ok) { (function mira() { if (Date.now() > fi || !(carregant('k-gruix') || carregant('k-bpa'))) { ok(); } else { setTimeout(mira, 150); } })(); });
  }
  function finsBpa(zona, k) {
    if (!window.Bpa || !zona) { return Promise.resolve(null); }
    var d = new Date(avuiISO() + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + k);
    var net = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 8); };
    var demana = fetch('https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=' + d.toISOString().slice(0, 10) + ';1').then(function (r) { return r.json(); }).then(function (b) {
      var z = window.Bpa.vigents(b).filter(function (x) { return net(x.nom_zona) === net(zona); })[0];
      return z ? String(z.datavalidesabutlleti || z.databutlleti || '').slice(0, 10) || null : null;
    }).catch(function () { return null; });
    return Promise.race([demana, new Promise(function (ok) { setTimeout(function () { ok(null); }, 6000); })]);
  }
  function desaRuta(boto) {
    var r = window.rutaMuntanya && window.rutaMuntanya(); if (!r || !r.m || !r.m.length) { return; }
    var lats = r.m.map(function (p) { return p.lat; }), lons = r.m.map(function (p) { return p.lon; });
    var b = [[Math.min.apply(null, lats), Math.min.apply(null, lons)], [Math.max.apply(null, lats), Math.max.apply(null, lons)]];
    desa({
      v: 2, tipus: 'ruta', bpaFins: r.bpaFins || null, recta: r.recta || 0, avisos: r.avisos || [], nom: r.nom || 'La teva ruta', bbox: amplia(b, 300), mapa: r.mapa,
      punts: r.m.map(function (p) {
        return [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5, p.alt == null ? null : Math.round(p.alt), CODI.indexOf(p.neu) < 0 ? 4 : CODI.indexOf(p.neu), p.pmax == null ? null : Math.round(p.pmax), Math.round(p.d)];
      }),
      calca: r.calca ? [r.calca.lat, r.calca.lon, Math.round(r.calca.alt), r.talls || 0] : null,
      trams: (r.trams || []).map(function (t) { return [t.ini.lat, t.ini.lon, Math.round(t.pmax), t.ambNeu ? 1 : t.neuNd ? 2 : 0]; }),
      xifres: xifres('#ruta-res'), tramsHtml: senseIds($('ruta-trams').innerHTML), bpa: senseIds($('ruta-bpa').innerHTML)
    }, boto);
  }
  function iniciMuntanya() {
    if (!$('fitxa') || !('caches' in window)) { return; }
    botoDesa('#fitxa > .m-cap', 'f-desa', desaLloc);
    var res = $('ruta-res');
    if (res) {
      botoDesa('#ruta-nom', 'ruta-desa', desaRuta);
      // Ruta nova: el botó torna a estar disponible
      new MutationObserver(function () {
        var b = $('ruta-desa'); if (b && b.disabled) { b.disabled = false; b.textContent = '📥 Desa per anar sense cobertura'; var a = res.querySelector('.sortida-avis'); if (a) { a.remove(); } }
      }).observe($('ruta-nom'), { childList: true, characterData: true, subtree: true });
    }
    new MutationObserver(function () {
      var b = $('f-desa'); if (b && b.disabled) { b.disabled = false; b.textContent = '📥 Desa per anar sense cobertura'; var a = $('fitxa').querySelector('.sortida-avis'); if (a) { a.remove(); } }
    }).observe($('f-nom'), { childList: true, characterData: true, subtree: true });
  }

  // =================== SORTIDA.HTML: EL VISOR ===================
  var V = { mapa: null, capa: null, e: null, gps: null, jo: null, cercle: null };
  function llista() {
    var l = llegeix(), el = $('s-llista');
    $('s-buit').hidden = l.length > 0;
    el.innerHTML = l.map(function (e) {
      var det = e.tipus === 'ruta' && e.punts && e.punts.length ? km(e.punts[e.punts.length - 1][5]) + '\u00a0km' : (e.alt != null ? nf(e.alt) + '\u00a0m' : '');
      return '<li><button type="button" class="s-obre" data-id="' + esc(e.id) + '"><span class="s-ic" aria-hidden="true">' + (e.tipus === 'ruta' ? '🥾' : '⛰') + '</span>' +
        '<span><b>' + esc(e.nom) + '</b><small><span>' + (e.tipus === 'ruta' ? 'Ruta' : 'Lloc') + '</span> · ' + det + ' · <span>desada ' + dEl('el', dataHora(e.desat)) + '</span></small></span></button>' +
        '<button type="button" class="s-esborra" data-id="' + esc(e.id) + '" aria-label="Esborra">✕</button></li>';
    }).join('');
    el.querySelectorAll('.s-obre').forEach(function (b) { b.addEventListener('click', function () { obre(b.getAttribute('data-id')); }); });
    el.querySelectorAll('.s-esborra').forEach(function (b) {
      b.addEventListener('click', function () {
        // Dos tocs: el primer demana confirmació (un toc sense voler a la muntanya esborraria el mapa desat sense cobertura)
        if (!b.classList.contains('s-confirma')) {
          b.classList.add('s-confirma'); b.textContent = 'Esborra'; b.setAttribute('aria-label', 'Esborra');
          clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove('s-confirma'); b.textContent = '✕'; }, 3500);
          return;
        }
        clearTimeout(b._t);
        var id = b.getAttribute('data-id'), resta = llegeix().filter(function (x) { return x.id !== id; });
        escriu(resta); neteja(resta); llista();
        if (V.e && V.e.id === id) { if (V.gps != null) { onSoc(); } $('s-detall').hidden = true; V.e = null; history.replaceState(null, '', location.pathname); }
      });
    });
  }

  function obre(id) {
    var e = llegeix().filter(function (x) { return x.id === id; })[0]; if (!e) { return; }
    V.e = e; V.max = null; V.amb = null; V.pos = null;
    // Butlletí desat: només val fins al dia de validesa (sense saber-lo, el dia que es va desar)
    var desatEl = new Date(e.desat).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }), bpaVal = (e.bpaFins || desatEl) >= avuiISO();
    history.replaceState(null, '', '#' + id);
    $('s-detall').hidden = false;
    $('s-nom').textContent = e.nom;
    $('s-meta').innerHTML = '<span>' + (e.tipus === 'ruta' ? 'Ruta' : 'Lloc') + '</span> · <span>desada ' + dEl('el', dataHora(e.desat)) + '</span>' +
      (e.mapa && e.mapa.data ? ' · <span>neu de la imatge Sentinel-2 ' + dEl('del', dataCat(e.mapa.data)) + '</span>' : '');
    // Xifres desades
    var h = '';
    if (e.tipus === 'lloc') {
      // Indicador de neu com el de la fitxa (arc), amb la xifra desada tal qual
      var pn = parseFloat(String(e.pct).replace(',', '.')), arc = isFinite(pn) ? Math.max(0, Math.min(100, pn)) : 0;
      var col = !isFinite(pn) ? '#8a94a6' : 'var(--neu-' + (pn >= 70 ? 'p70' : pn >= 40 ? 'p40' : pn >= 15 ? 'p15' : 'p0') + ')';
      h += '<p class="s-sub">' + esc(e.sub) + '</p><div class="s-veredicte"><svg viewBox="0 0 120 70" class="m-indicador s-indicador" role="img" aria-label="' + esc(e.pct) + '">' +
        '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="var(--targeta-vora)" stroke-width="12" stroke-linecap="round"/>' +
        '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" class="m-arc" style="stroke:' + col + '" stroke-width="12" stroke-linecap="round" pathLength="100" stroke-dasharray="' + arc + ' 100"/>' +
        '<text x="60" y="58" text-anchor="middle" class="m-pct">' + esc(e.pct) + '</text></svg><div><p class="m-frase">' + esc(e.frase) + '</p><p class="m-explica">' + esc(e.explica) + '</p></div></div>';
    }
    // Al mòbil: xifra sense valor o amb explicació llarga, tota la fila; les curtes, de dues en dues (com a la fitxa)
    var xs = (e.xifres || []).map(function (x) { return !bpaVal && String(x[1]).trim() !== '–' && (x[3] === 'bpa' || /\bBPA\b/.test(x[0])) ? [x[0], 'Caducat', 'Consulta bpa.icgc.cat'] : x; });
    var amples = xs.map(function (x) { return String(x[1]).trim() === '–' || String(x[2] || '').trim().length > 55; });
    var soles = amples.map(function (a, i) { return a ? -1 : i; }).filter(function (i) { return i >= 0; });
    if (soles.length % 2) { amples[soles[soles.length - 1]] = true; }
    h += '<div class="estat ll-endreca">' + xs.map(function (x, i) {
      return '<div class="xifra' + (amples[i] ? ' ll-ample' : '') + '"><span class="etiqueta">' + esc(x[0]) + '</span><span class="valor">' + esc(String(x[1]).replace(/(\d)(cm|km|m)$/, '$1 $2')) + '</span><span class="detall">' + esc(x[2]) + '</span></div>';
    }).join('') + '</div>';
    $('s-xifres').innerHTML = h;
    var ex = '';
    if (e.tipus === 'ruta') {
      if (!e.v) { ex += '<p class="s-atencio">Aquesta ruta es va desar amb una versió anterior del web: els trams sense dades de neu o de pendent hi poden sortir com a «sense neu» o sense marcar. Torna-la a analitzar i a desar.</p>'; }
      ex += (e.avisos || []).map(function (t) { return '<p class="s-atencio">' + esc(t) + '</p>'; }).join('');
    }
    // Les rutes desades abans portaven un «✓»: no es torna a ensenyar
    if (e.tramsHtml && !/ruta-ok/.test(e.tramsHtml)) { ex += '<div class="grafic">' + e.tramsHtml + '</div>'; }
    ex += '<div class="grafic"><h3>' + (e.tipus === 'ruta' ? 'Perill d\'allaus a la ruta' : 'Allaus a la zona') + '</h3><div class="m-bpa ruta-bpa">' + htmlBpa(e, bpaVal, desatEl) + '</div></div>';
    $('s-extra').innerHTML = ex;
    $('s-gps').textContent = '';
    pintaMapa(e);
    // Quiet, el GPS pot trigar a donar una altra posició: es torna a dir l'última (i, si ja no hi ha senyal, que ho és)
    if (V.gps != null && V.coords) { infoJo(V.coords); if (V.vell) { gpsVell(true); } } else if (V.gps != null) { $('s-gps').textContent = 'Buscant el senyal del GPS…'; }
    $('s-detall').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // El butlletí desat: mai «d'avui», sempre amb el dia; caducat, cap grau
  function htmlBpa(e, val, desatEl) {
    var a = '<a href="https://bpa.icgc.cat/" target="_blank" rel="noopener">bpa.icgc.cat</a>';
    if (!e.bpa) { return '<p><span>No s\'hi va desar cap butlletí d\'allaus. Consulta</span> ' + a + '.</p>'; }
    // Fora de les zones de l'ICGC, o si el butlletí no va carregar, no se'n va desar cap: ni «Butlletí de l'ICGC desat» ni «va caducar»
    if (!e.bpaFins) {
      var c = document.createElement('div'); c.innerHTML = e.bpa;
      if (!c.querySelector('.bpa-grau') && !Array.prototype.some.call(c.querySelectorAll('.num'), function (n) { return /\d/.test(n.textContent); })) {
        return !c.querySelector('.ruta-bpa-z') && c.querySelector('a[href*="meteo.ad"]') ? c.innerHTML : '<p><span>No s\'hi va desar cap butlletí d\'allaus. Consulta</span> ' + a + '.</p>';
      }
    }
    if (!val) { return '<p><b>' + (e.bpaFins ? 'El butlletí desat va caducar ' + dEl('el', dataCat(e.bpaFins)) : 'El butlletí desat era ' + dEl('del', dataCat(desatEl)) + ' i ja no serveix') + '</b> · <span>Consulta el d\'avui a</span> ' + a + '.</p>'; }
    var d = document.createElement('div'); d.innerHTML = e.bpa;
    if (e.tipus === 'ruta') { d.querySelectorAll('p.peu:not(.ruta-bpa-fora)').forEach(function (p) { p.remove(); }); }   // hi deia «d'avui» i l'enllaç
    return d.innerHTML + '<p class="peu"><span>Butlletí de l\'ICGC desat ' + dEl('el', dataCat(desatEl)) + '</span> · ' + (e.bpaFins ? '<span>vàlid fins ' + dEl('al', dataCat(e.bpaFins)) + '</span> · ' : '') + '<span>Si tens cobertura, mira si n\'hi ha un de nou a</span> ' + a + '.</p>';
  }

  // La neu tal com es va desar: el fitxer del mapa es diu sempre igual, i demanar-lo a la xarxa donaria la d'avui amb la data vella
  function capaDesada(e, op) {
    var g = L.layerGroup(), m = e.mapa, v = '?v=' + encodeURIComponent(m.v || m.data);
    var parts = (m.capes.neu_parts || []).filter(function (p) { return talla(p.limits, e.bbox); });
    var posa = function (c, l) {
      return Promise.all(l.map(function (p) { return c.match(abs(p.fitxer + v)).then(function (r) { return r ? r.blob() : null; }); })).then(function (bs) {
        if (!l.length || bs.some(function (b) { return !b; })) { return false; }
        if (V.urls) { V.urls.forEach(URL.revokeObjectURL); }
        V.urls = bs.map(function (b) { return URL.createObjectURL(b); });
        // Sense el color d'on no es veia el terreny, com a la resta de mapes (comu.js pngNeuColor)
        return Promise.all(V.urls.map(function (u) { return window.pngNeuColor ? window.pngNeuColor(u, null) : null; })).then(function (us) {
          us.forEach(function (u) { if (u) { V.urls.push(u); } });
          l.forEach(function (p, i) { L.imageOverlay(us[i] || V.urls[i], p.limits, op).addTo(g); });
          return true;
        });
      });
    };
    // Un mapa sense la capa semblaria un mapa sense neu: es diu
    var sense = function () { if (V.e === e) { $('s-extra').insertAdjacentHTML('afterbegin', '<p class="s-atencio">No s\'ha trobat la capa de neu desada: el mapa no ensenya on hi havia neu.</p>'); } };
    if (!('caches' in window)) { sense(); }
    else {
      caches.open(CAU).then(function (c) { return posa(c, parts).then(function (ok) { return ok || posa(c, [{ fitxer: m.capes.neu, limits: m.limits }]); }); })
        .then(function (ok) { if (!ok) { sense(); } }).catch(sense);
    }
    return g;
  }

  // La neu d'un punt és la del mapa desat que es veu, no la de l'última imatge (punt.js)
  function desatDe() { return V.e && V.e.mapa ? { mapa: V.e.mapa, cau: CAU } : null; }
  function pintaMapa(e) {
    if (!V.mapa) {
      V.mapa = L.map('s-mapa', { zoomSnap: 0.5, minZoom: ZMIN - 1, maxZoom: 17 });
      new (window.TopoNet || L.TileLayer)(TOPO, { maxNativeZoom: ZMAX, maxZoom: 17, attribution: window.credit('icgc-mapa') }).addTo(V.mapa);
      L.control.scale({ imperial: false }).addTo(V.mapa);
      if (window.Punt) { window.Punt.activa(V.mapa, { fitxa: false, desat: desatDe }); }
    }
    if (V.capa) { V.mapa.removeLayer(V.capa); }
    V.capa = L.featureGroup().addTo(V.mapa);
    if (e.mapa && e.mapa.capes) {
      capaDesada(e, { pane: window.planolNeu ? window.planolNeu(V.mapa) : 'overlayPane', opacity: 0.55, className: 'capa-neu', attribution: window.credit('s2') }).addTo(V.capa);
    }
    if (e.tipus === 'ruta') {
      var m = e.punts, ini = 0;
      for (var i = 1; i <= m.length; i++) {
        if (i === m.length || m[i][3] !== m[ini][3]) {
          var tram = m.slice(ini, Math.min(i + 1, m.length)).map(function (p) { return [p[0], p[1]]; });
          L.polyline(tram, { color: '#fff', weight: 8, opacity: 0.9, interactive: false }).addTo(V.capa);
          L.polyline(tram, { color: COLORS[CODI[m[ini][3]]], weight: 5, interactive: false }).addTo(V.capa);
          ini = i;
        }
      }
      (e.trams || []).forEach(function (t, k) {
        L.circleMarker([t[0], t[1]], { radius: 9, color: '#fff', weight: 2, fillColor: t[3] === 2 ? '#64748b' : t[3] ? '#e11d48' : '#f59e0b', fillOpacity: 1 })
          .bindTooltip('Tram ' + (k + 1) + ': ' + t[2] + '°').addTo(V.capa);
      });
      L.circleMarker([m[0][0], m[0][1]], { radius: 6, color: '#fff', weight: 2, fillColor: '#16a34a', fillOpacity: 1 }).bindTooltip('Inici').addTo(V.capa);
      L.circleMarker([m[m.length - 1][0], m[m.length - 1][1]], { radius: 6, color: '#fff', weight: 2, fillColor: '#0f172a', fillOpacity: 1 }).bindTooltip('Final').addTo(V.capa);
      if (e.calca) {
        var mc = L.marker([e.calca[0], e.calca[1]], { icon: L.divIcon({ className: 'ruta-calca', html: '', iconSize: [28, 28] }) })
          .addTo(V.capa), nc = (e.calca[3] ? 'Aquí comença el primer tram llarg de neu (' : 'Aquí comença la neu continuada (') + nf(e.calca[2]) + '\u00a0m)';
        mc.bindTooltip(nc); V.mapa.whenReady(function () { if (mc.getElement()) { mc.getElement().setAttribute('aria-label', nc); } });   // el primer cop, el mapa encara no té vista
      }
      V.mapa.fitBounds(L.latLngBounds(m.map(function (p) { return [p[0], p[1]]; })).pad(0.1));
    } else {
      L.circleMarker([e.lat, e.lon], { radius: 8, color: '#fff', weight: 2, fillColor: '#f97316', fillOpacity: 1 }).bindTooltip(esc(e.nom)).addTo(V.capa);
      V.mapa.setView([e.lat, e.lon], 14);
    }
    setTimeout(function () { V.mapa.invalidateSize(); }, 50);
  }

  // On soc: GPS del mòbil (no necessita cobertura) + relleu i neu desats
  function onSoc() {
    var b = $('s-onsoc');
    if (V.gps != null) {
      navigator.geolocation.clearWatch(V.gps); oblidaGps();
      b.textContent = '📍 On soc'; b.setAttribute('aria-pressed', 'false');
      encaixaGps();
      return;
    }
    if (!navigator.geolocation) { $('s-gps').textContent = 'Aquest dispositiu no té GPS.'; return; }
    V.negat = false; estatMode();
    b.textContent = '📍 Deixa de seguir-me'; b.setAttribute('aria-pressed', 'true');
    $('s-gps').textContent = 'Buscant el senyal del GPS…';
    var primer = true;
    V.gps = navigator.geolocation.watchPosition(function (pos) {
      var c = pos.coords, ll = [c.latitude, c.longitude];
      if (!V.jo) {
        V.cercle = L.circle(ll, { radius: c.accuracy, color: '#2563eb', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(V.mapa);
        V.jo = L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(V.mapa);
      } else { V.jo.setLatLng(ll); V.cercle.setLatLng(ll).setRadius(c.accuracy); }
      if (primer) { V.mapa.setView(ll, Math.max(V.mapa.getZoom(), 14)); }
      V.hora = new Date(pos.timestamp || Date.now());
      V.coords = c;
      gpsVell(false);
      infoJo(c);
      if (M.obert) { pintaMode(c); }
      encaixaGps(primer); primer = false;
    }, function (err) {
      // Pèrdua momentània del senyal: es continua buscant, i es diu de quan és l'última posició
      if (err.code !== 1) { gpsVell(true); encaixaGps(); return; }
      $('s-gps').textContent = 'Cal donar permís d\'ubicació al navegador.';
      navigator.geolocation.clearWatch(V.gps); oblidaGps(); V.negat = true; estatMode();
      b.textContent = '📍 On soc'; b.setAttribute('aria-pressed', 'false');
      encaixaGps();
    }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  }
  // GPS aturat o sense permís: l'última posició ja no és «on soc», ni en obrir una altra sortida ni al Mode sortida
  function oblidaGps() { V.gps = V.hora = V.coords = M.ult = null; V.vell = false; }
  function gpsVell(si) {
    V.vell = si;
    var el = $('s-gps'), av = $('s-senyal'), x = M.bloc && M.bloc.querySelector('.ms-xifres'), hora = V.hora && String(V.hora.getHours()).padStart(2, '0') + ':' + String(V.hora.getMinutes()).padStart(2, '0');
    if (V.jo) { V.jo.setStyle({ fillOpacity: si ? 0.35 : 1 }); }
    if (x) { x.style.opacity = si && hora ? '.5' : ''; }
    estatMode();
    if (!si) { if (av) { av.remove(); } return; }
    if (!hora) { el.textContent = 'No s\'ha pogut obtenir la posició. Es continua buscant: prova-ho a cel obert.'; }
    else if (!av) { el.insertAdjacentHTML('afterbegin', '<p class="s-fora" id="s-senyal">⚠ <span>Sense senyal del GPS: última posició de les ' + hora + '</span></p>'); }
  }
  // Al mòbil (app): amb «On soc» actiu, el botó, la posició i el mapa sencer (amb els controls i l'escala) caben entre la
  // capçalera plegada i la barra de pestanyes de baix, sense haver de fer scroll per sobre del mapa. A l'ordinador no fa res.
  function encaixaGps(desplaca) {
    var el = $('s-mapa'), arrel = document.documentElement, barra = el.previousElementSibling;
    if (!V.mapa) { return; }
    if (V.gps == null || !arrel.classList.contains('app-mobil') || !barra) {
      if (el.style.height) { el.style.height = ''; el.style.minHeight = ''; V.mapa.invalidateSize(); }
      return;
    }
    var dalt = parseFloat(getComputedStyle(arrel).scrollPaddingTop) || 0, ba = document.querySelector('.barra-app');
    var h = Math.max(240, Math.round(window.innerHeight - dalt - (ba ? ba.offsetHeight : 0) - barra.offsetHeight - 24));
    if (el.style.height !== h + 'px') { el.style.minHeight = '240px'; el.style.height = h + 'px'; V.mapa.invalidateSize(); }
    if (desplaca) { window.scrollTo({ top: window.scrollY + barra.getBoundingClientRect().top - dalt }); }
  }
  window.addEventListener('resize', function () { if (V.gps != null || ($('s-mapa') && $('s-mapa').style.height)) { setTimeout(encaixaGps, 0); } });   // després que comu.js posi o tregui html.app-mobil

  // On ets de la ruta: { i: mostra, dm: metres fins a la ruta, dubte }. Si la traça passa dues vegades pel mateix lloc (anada i
  // tornada), es tria el pas que lliga amb el que ja has fet; si encara no se sap, dubte = true i no es diu què falta.
  function posRuta(ll, m) {
    var clau = ll.join(',');
    if (V.pos && V.pos.clau === clau) { return V.pos; }
    var ds = m.map(function (p) { return dist(ll, p); }), dm = Math.min.apply(null, ds), pas = [], cur = null;
    ds.forEach(function (d, i) {
      if (d > dm + 50) { cur = null; return; }
      if (!cur) { cur = { i: i, d: d }; pas.push(cur); } else if (d < cur.d) { cur.i = i; cur.d = d; }
    });
    var r = { clau: clau, dm: dm, i: pas[0].i, dubte: false };
    if (dm <= 150) {
      var ult = pas[pas.length - 1], lluny = m[ult.i][5] - m[pas[0].i][5] > 500;
      if (V.max == null && lluny) {
        // Encara no se sap si vas o tornes: es mira cap on avances (75 m) des de la primera posició
        if (V.amb == null) { V.amb = pas[0].i; }
        var mou = pas[0].i - V.amb;
        if (mou >= 3) { V.max = r.i; } else if (mou <= -3) { r.i = V.max = ult.i; } else { r.dubte = true; }
      } else {
        var ref = V.max == null ? null : V.max, millor = Infinity;
        pas.forEach(function (q) {   // endarrere costa el triple que endavant; i cada 5 m més lluny, com una mostra
          var cost = (ref == null ? 0 : q.i < ref ? 3 * (ref - q.i) : q.i - ref) + (q.d - dm) / 5;
          if (cost < millor) { millor = cost; r.i = q.i; }
        });
        if (V.max == null || r.i > V.max) { V.max = r.i; }
      }
    }
    return (V.pos = r);
  }

  // Amb un error més gran que la distància a què ja es considera que ets fora de la ruta (150 m), no se sap on ets: ni quilòmetres, ni pendent, ni neu
  var ERR_MAX = 150;
  function imprecisa(c) { return c.accuracy > ERR_MAX; }
  function infoJo(c) {
    var e = V.e, ll = [c.latitude, c.longitude];
    var parts = ['<b>' + (c.altitude != null ? nf(c.altitude) + '\u00a0m (GPS)' : 'Posició GPS') + '</b>'], ruta = '';
    var acc = '<small>± ' + nf(c.accuracy) + '\u00a0m</small>';
    if (imprecisa(c)) {
      $('s-gps').innerHTML = '<p>' + parts.join('') + ' ' + acc + '</p><p class="s-fora"><span>La posició encara és massa imprecisa per saber on ets: espera un moment a cel obert.</span></p>';
      return;
    }
    if (e && e.tipus === 'ruta') {
      var m = e.punts, on = posRuta(ll, m), mi = on.i, dm = on.dm;
      var maxA = -Infinity, puja = 0;
      for (var i = mi + 1; i < m.length; i++) { if (m[i][2] != null && m[i - 1][2] != null && m[i][2] > m[i - 1][2]) { puja += m[i][2] - m[i - 1][2]; } if (m[i][2] > maxA) { maxA = m[i][2]; } }
      ruta = dm > 150 ? '<p class="s-fora">⚠ <span>Ets a ' + nf(Math.round(dm / 10) * 10) + '\u00a0m de la ruta</span></p>'
        : on.dubte ? '<p><span>La ruta passa dues vegades per aquí: quan avancis una mica se sabrà quant falta.</span></p>'
        : m[m.length - 1][5] - m[mi][5] < 50 ? '<p><span>Ets al final de la ruta</span></p>'
        : '<p><span>Km ' + km(m[mi][5]) + ' de ' + km(m[m.length - 1][5]) + '</span> · <span>falten ' + km(m[m.length - 1][5] - m[mi][5]) + '\u00a0km i +' + nf(Math.round(puja / 10) * 10) + '\u00a0m de pujada</span></p>';
      var seg = null;
      for (var k = mi; k < m.length; k++) { if (m[k][4] >= 30) { seg = m[k]; break; } }
      if (seg && dm <= 150) {
        ruta += '<p class="s-dret">⚠ <span>' + (seg[5] - m[mi][5] < 50 ? 'Ara passes per terreny de 30° o més (fins a ' + seg[4] + '°)'
          : 'Pròxim tram de 30° o més d\'aquí a ' + km(seg[5] - m[mi][5]) + '\u00a0km (fins a ' + seg[4] + '°)') + '</span></p>';
      }
    }
    $('s-gps').innerHTML = '<p>' + parts.join('') + ' ' + acc + '</p>' + ruta + '<p class="s-relleu" id="s-relleu"></p>';
    var el = $('s-relleu');
    if (window.Punt) {
      window.Punt.info(ll[0], ll[1], desatDe).then(function (o) {
        if (!el.isConnected) { return; }   // ja hi ha una posició més nova
        var t = [];
        if (o.alt != null) { t.push('<span>Relleu: ' + nf(o.alt) + '\u00a0m</span>'); }
        if (o.pend != null) { t.push('<span>pendent ' + nf(o.pend) + '°</span>' + (o.or ? ' <span>' + o.or + '</span>' : '')); }
        if (o.neu) { t.push('<span>' + { neu: '❄ neu', clapes: 'clapes de neu', sense: 'sense neu', nuvol: 'núvol' }[o.neu] + '</span>' + (o.data ? ' <span>(imatge ' + dEl('del', dataCat(o.data)) + ')</span>' : '')); }
        else { t.push('<span>sense dades de neu</span>'); }
        el.innerHTML = t.join(' · ') + (o.pmax >= 30 && ruta.indexOf('Ara passes') < 0 ? '<br><span>Pendent de ' + nf(o.pmax) + '° a prop (30° o més)</span>' : '');
        encaixaGps();
      }).catch(function () {});
    }
  }

  // ---------- Mode sortida (app al mòbil) ----------
  // Pantalla fosca a pantalla completa, sempre encesa (Wake Lock), amb lletra grossa: l'altitud del GPS, si hi ha neu
  // on ets (la capa desada, Punt.info), la cota de neu de la zona (de l'actual.json de l'última sortida desada, que pot ser d'una
  // imatge més nova que el mapa: per això en diu la data; la mateixa regla que la fitxa de zona: ≥ 2 % nevat i ajust R² ≥ 0,7) i, a les rutes, quant falta i el pròxim tram de 30° o més.
  // Res de nou per baixar: tot surt del que es va desar. A l'ordinador el botó no surt (estil.css).
  var LANGS = (document.documentElement.lang || 'ca').slice(0, 2);
  var MT = {
    ca: { boto: 'Mode sortida', botoD: 'pantalla fosca i sempre encesa', tanca: 'Surt del mode sortida', alt: 'Altitud (GPS)', neu: 'Neu on ets',
      cota: 'Cota de neu', pend: 'Pendent', ruta: 'Ruta', falta: 'falten {0}\u00a0km · +{1}\u00a0m', fet: 'km {0} de {1}', fora: 'Ets a {0}\u00a0m de la ruta',
      dret: 'Pròxim tram de 30° o més: d\'aquí a {0}\u00a0km', araDret: 'Ara: terreny de 30° o més', aTocar: 'Pendent de {0}° a prop (30° o més)', per: '{0}\u00a0m per sobre', sota: '{0}\u00a0m per sota',
      sense: 'sense prou neu a la zona per calcular-la', imatge: 'imatge del {0}', buscant: 'Buscant el senyal del GPS…',
      encesa: 'Pantalla sempre encesa', noEncesa: 'Aquest mòbil no pot mantenir la pantalla encesa: toca-la de tant en tant',
      permis: 'Cal donar permís d\'ubicació.', senseGps: 'No hi ha senyal del GPS. Prova-ho a cel obert.', imprecis: 'La posició encara és massa imprecisa per saber on ets: espera un moment a cel obert.', final: 'Ets al final de la ruta', ultima: 'Sense senyal: última posició de les {0}', dubte: 'la ruta hi passa dues vegades: avança una mica', sota2: 'Dades desades el {0}. Porta sempre mapa i consulta el butlletí d\'allaus.',
      neuK: { neu: 'Neu', clapes: 'Clapes de neu', sense: 'Sense neu', nuvol: 'No se sap (núvol)', nd: 'Sense dades' }, loc: 'ca-ES' },
    es: { boto: 'Modo salida', botoD: 'pantalla oscura y siempre encendida', tanca: 'Salir del modo salida', alt: 'Altitud (GPS)', neu: 'Nieve donde estás',
      cota: 'Cota de nieve', pend: 'Pendiente', ruta: 'Ruta', falta: 'faltan {0}\u00a0km · +{1}\u00a0m', fet: 'km {0} de {1}', fora: 'Estás a {0}\u00a0m de la ruta',
      dret: 'Próximo tramo de 30° o más: a {0}\u00a0km', araDret: 'Ahora: terreno de 30° o más', aTocar: 'Pendiente de {0}° cerca (30° o más)', per: '{0}\u00a0m por encima', sota: '{0}\u00a0m por debajo',
      sense: 'sin nieve suficiente en la zona para calcularla', imatge: 'imagen del {0}', buscant: 'Buscando la señal del GPS…',
      encesa: 'Pantalla siempre encendida', noEncesa: 'Este móvil no puede mantener la pantalla encendida: tócala de vez en cuando',
      permis: 'Hay que dar permiso de ubicación.', senseGps: 'No hay señal del GPS. Prueba a cielo abierto.', imprecis: 'La posición todavía es demasiado imprecisa para saber dónde estás: espera un momento a cielo abierto.', final: 'Estás al final de la ruta', ultima: 'Sin señal: última posición de las {0}', dubte: 'la ruta pasa dos veces por aquí: avanza un poco', sota2: 'Datos guardados el {0}. Lleva siempre mapa y consulta el boletín de aludes.',
      neuK: { neu: 'Nieve', clapes: 'Manchas de nieve', sense: 'Sin nieve', nuvol: 'No se sabe (nube)', nd: 'Sin datos' }, loc: 'es-ES' },
    en: { boto: 'Trip mode', botoD: 'dark screen that stays on', tanca: 'Leave trip mode', alt: 'Altitude (GPS)', neu: 'Snow where you are',
      cota: 'Snow line', pend: 'Slope', ruta: 'Route', falta: '{0}\u00a0km · +{1}\u00a0m to go', fet: 'km {0} of {1}', fora: 'You are {0}\u00a0m off the route',
      dret: 'Next stretch of 30° or more: in {0}\u00a0km', araDret: 'Now: terrain of 30° or more', aTocar: '{0}° slope nearby (30° or steeper)', per: '{0}\u00a0m above it', sota: '{0}\u00a0m below it',
      sense: 'not enough snow in the zone to work it out', imatge: 'image of {0}', buscant: 'Looking for GPS signal…',
      encesa: 'Screen stays on', noEncesa: 'This phone can\'t keep the screen on: tap it now and then',
      permis: 'Location permission is needed.', senseGps: 'No GPS signal. Try under open sky.', imprecis: 'The position is still too rough to tell where you are: wait a moment under open sky.', final: 'You are at the end of the route', ultima: 'No signal: last position at {0}', dubte: 'the route passes here twice: move on a little', sota2: 'Data saved on {0}. Always carry a map and check the avalanche bulletin.',
      neuK: { neu: 'Snow', clapes: 'Patchy snow', sense: 'No snow', nuvol: 'Unknown (cloud)', nd: 'No data' }, loc: 'en-GB' }
  }[LANGS] || null;
  var M = { obert: false, bloc: null, surt: null, zones: null, actual: null, meta: null, color: null, lloc: null };
  function mf(t) { var a = arguments; t = String(t).replace(/\{(\d)\}/g, function (m, k) { return a[Number(k) + 1]; }); return window.elsDies ? window.elsDies(t) : t; }   // «de l'1 de gener», no «del 1» (comu.js)
  function mn(x, d) { return Number(x).toLocaleString(MT.loc, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
  function mData(iso, hora) {
    var d = new Date(String(iso).length <= 10 ? iso + 'T12:00:00' : iso);
    var t = d.toLocaleDateString(MT.loc, { day: 'numeric', month: 'short' }).replace(' de ', ' ');   // «15 des.», com a la resta del web
    return hora ? t + ' · ' + d.toLocaleTimeString(MT.loc, { hour: '2-digit', minute: '2-digit' }) : t;
  }
  function mkm(m) { return m >= 10000 ? mn(m / 1000, 1) : mn(m / 1000, m < 1000 ? 2 : 1); }
  function dins(pt, anell) {
    var x = pt[1], y = pt[0], c = false;
    for (var i = 0, j = anell.length - 1; i < anell.length; j = i++) {
      var xi = anell[i][0], yi = anell[i][1], xj = anell[j][0], yj = anell[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) { c = !c; }
    }
    return c;
  }
  function zonaDe(ll) {
    if (!M.zones) { return null; }
    for (var i = 0; i < M.zones.features.length; i++) {
      var f = M.zones.features[i], g = f.geometry, ps = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      for (var k = 0; k < ps.length; k++) { if (dins(ll, ps[k][0])) { return f.properties.nom; } }
    }
    return null;
  }
  function carregaMode() {
    var j = function (u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); };
    // Quan arriben (de la memòria desada), es torna a pintar amb l'última posició: la cota surt encara que no et moguis
    var repinta = function () { if (M.obert && M.ult) { pintaMode(M.ult); } };
    if (!M.zones) { j('dades/zones.geojson').then(function (g) { M.zones = g; repinta(); }).catch(function () {}); }
    if (!M.actual) { j('dades/actual.json').then(function (a) { M.actual = a; repinta(); }).catch(function () {}); }
  }
  function blocMode() {
    if (M.bloc) { return M.bloc; }
    var b = document.createElement('div');
    b.className = 'ms'; b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true'); b.setAttribute('aria-labelledby', 'ms-nom');
    b.setAttribute('translate', 'no'); b.hidden = true;
    b.innerHTML = '<div class="ms-cap"><div><b id="ms-nom"></b><span id="ms-estat" class="ms-estat"></span></div>' +
      '<button type="button" class="ms-tanca" aria-label="' + esc(MT.tanca) + '">×</button></div>' +
      '<div class="ms-xifres">' +
        '<div class="ms-x ms-gran"><span class="ms-et">' + esc(MT.alt) + '</span><b id="ms-alt">–</b><small id="ms-acc"></small></div>' +
        '<div class="ms-x"><span class="ms-et">' + esc(MT.neu) + '</span><b id="ms-neu">–</b><small id="ms-neu-d"></small></div>' +
        '<div class="ms-x"><span class="ms-et">' + esc(MT.cota) + '</span><b id="ms-cota">–</b><small id="ms-cota-d"></small></div>' +
        '<div class="ms-x ms-ample"><span class="ms-et">' + esc(MT.pend) + '</span><b id="ms-pend">–</b><small id="ms-or"></small></div>' +
        '<div class="ms-x ms-ruta" id="ms-ruta" hidden><span class="ms-et">' + esc(MT.ruta) + '</span><b id="ms-km">–</b><small id="ms-falta"></small></div>' +
      '</div><p class="ms-avis" id="ms-avis" hidden></p><div class="ms-mapa" id="ms-mapa"></div><p class="ms-peu" id="ms-peu"></p>';
    document.body.appendChild(b);
    b.querySelector('.ms-tanca').addEventListener('click', function () { tancaMode(); });
    M.bloc = b;
    return b;
  }
  // La línia d'estat, sempre des d'aquí: primer el que passa amb el GPS (un «pantalla encesa» tapava que la posició era vella)
  // i, si va bé, si la pantalla queda encesa
  function estatMode() {
    if (!M.obert) { return; }
    var h = V.hora && String(V.hora.getHours()).padStart(2, '0') + ':' + String(V.hora.getMinutes()).padStart(2, '0');
    $('ms-estat').textContent = V.negat ? MT.permis : V.vell ? (h ? '⚠ ' + mf(MT.ultima, h) : MT.senseGps) : !V.coords ? MT.buscant : M.lloc ? '☀ ' + MT.encesa : M.noEncesa ? MT.noEncesa : '';
  }
  function wakeLock() {
    if (!M.obert) { return; }
    M.noEncesa = !('wakeLock' in navigator); estatMode();
    if (M.noEncesa) { return; }
    navigator.wakeLock.request('screen').then(function (l) {
      if (!M.obert) { l.release().catch(function () {}); return; }
      M.lloc = l; estatMode();
      l.addEventListener('release', function () { M.lloc = null; });
    }).catch(function () { M.noEncesa = true; estatMode(); });
  }
  function enVisible() { if (M.obert && document.visibilityState === 'visible' && !M.lloc) { wakeLock(); } }
  function obreMode() {
    var e = V.e; if (!e || !MT) { return; }
    carregaMode();
    var b = blocMode();
    $('ms-nom').textContent = e.nom;
    $('ms-peu').textContent = mf(MT.sota2, mData(e.desat, true));
    $('ms-ruta').hidden = e.tipus !== 'ruta';
    ['ms-alt', 'ms-neu', 'ms-cota', 'ms-pend', 'ms-km'].forEach(function (id) { $(id).textContent = '–'; });
    ['ms-acc', 'ms-neu-d', 'ms-cota-d', 'ms-or', 'ms-falta'].forEach(function (id) { $(id).textContent = ''; });
    $('ms-avis').hidden = true;
    b.hidden = false; M.obert = true;
    document.documentElement.classList.add('ms-obert');
    // El mapa de la sortida es mou a dins (en fosc); en sortir torna al seu lloc
    var mapa = $('s-mapa'); if (mapa) { M.marca = document.createComment('s-mapa'); mapa.parentNode.insertBefore(M.marca, mapa); $('ms-mapa').appendChild(mapa); mapa.style.height = ''; mapa.style.minHeight = ''; }
    if (V.mapa) { setTimeout(function () { V.mapa.invalidateSize(); if (V.jo) { V.mapa.setView(V.jo.getLatLng(), Math.max(V.mapa.getZoom(), 14)); } }, 60); }
    M.meta = document.querySelector('meta[name="theme-color"]'); if (M.meta) { M.color = M.meta.content; M.meta.content = '#000000'; }
    if (window.fullApp && window.fullApp.capa) { M.surt = window.fullApp.capa(function () { tancaMode(true); }); }
    document.addEventListener('visibilitychange', enVisible);
    wakeLock();
    if (V.gps == null) { onSoc(); }
    else if (V.coords) { pintaMode(V.coords); if (V.vell) { gpsVell(true); } }
  }
  function tancaMode(perEnrere) {
    if (!M.obert) { return; }
    M.obert = false; M.bloc.hidden = true;
    document.documentElement.classList.remove('ms-obert');
    document.removeEventListener('visibilitychange', enVisible);
    if (M.lloc) { M.lloc.release().catch(function () {}); M.lloc = null; }
    var mapa = $('s-mapa'); if (mapa && M.marca && M.marca.parentNode) { M.marca.parentNode.insertBefore(mapa, M.marca); M.marca.remove(); }
    if (V.mapa) { setTimeout(function () { V.mapa.invalidateSize(); encaixaGps(); }, 60); }
    if (M.meta && M.color) { M.meta.content = M.color; }
    if (M.surt && perEnrere !== true) { M.surt(); } M.surt = null;
    var bt = $('s-mode'); if (bt) { bt.focus(); }
  }
  function pintaMode(c) {
    var e = V.e, ll = [c.latitude, c.longitude];
    M.ult = c;
    $('ms-alt').textContent = c.altitude != null ? mn(c.altitude) + ' m' : '–';
    $('ms-acc').textContent = c.accuracy ? '± ' + mn(c.accuracy) + ' m' : '';
    estatMode();
    // Amb una posició massa imprecisa, res del que depèn d'on ets
    if (imprecisa(c)) {
      ['ms-neu', 'ms-cota', 'ms-pend', 'ms-km'].forEach(function (id) { $(id).textContent = '–'; });
      ['ms-neu-d', 'ms-cota-d', 'ms-or', 'ms-falta'].forEach(function (id) { $(id).textContent = ''; });
      $('ms-neu').className = ''; $('ms-avis').textContent = MT.imprecis; $('ms-avis').hidden = false;
      return;
    }
    // Ruta: el mateix càlcul que «On soc» (punt més proper de la ruta desada)
    var avis = '';
    if (e && e.tipus === 'ruta' && e.punts && e.punts.length) {
      var m = e.punts, on = posRuta(ll, m), mi = on.i, dm = on.dm;
      var puja = 0;
      for (var i = mi + 1; i < m.length; i++) { if (m[i][2] != null && m[i - 1][2] != null && m[i][2] > m[i - 1][2]) { puja += m[i][2] - m[i - 1][2]; } }
      var tot = m[m.length - 1][5];
      if (dm > 150) { $('ms-km').textContent = '⚠'; $('ms-falta').textContent = mf(MT.fora, mn(Math.round(dm / 10) * 10)); }
      else if (on.dubte) { $('ms-km').textContent = '–'; $('ms-falta').textContent = MT.dubte; }
      else {
        $('ms-km').textContent = mf(MT.fet, mkm(m[mi][5]), mkm(tot));
        $('ms-falta').textContent = tot - m[mi][5] < 50 ? MT.final : mf(MT.falta, mkm(tot - m[mi][5]), mn(Math.round(puja / 10) * 10));
        for (var k = mi; k < m.length; k++) {
          if (m[k][4] >= 30) { avis = m[k][5] - m[mi][5] < 50 ? MT.araDret + ' (' + m[k][4] + '°)' : mf(MT.dret, mkm(m[k][5] - m[mi][5])) + ' (' + m[k][4] + '°)'; break; }
        }
      }
    }
    // Cota de neu de la zona on ets (la imatge desada) i on quedes respecte d'ella
    var z = zonaDe(ll), a = M.actual && window.vistaZona(M.actual, z), zd = z && a && a.zones ? a.zones[z] : null, alt = c.altitude;
    if (zd && zd.pct_nevat != null) {
      var ok = zd.pct_nevat >= 2 && (zd.r2 == null || zd.r2 >= 0.7) && zd.cota != null;
      var cota = ok ? (window.cota50 ? window.cota50(zd.cota) : Math.round(zd.cota / 50) * 50) : null;   // arrodonida a 50 m, com a tot el web
      $('ms-cota').textContent = ok ? mn(cota) + ' m' : '–';
      var d = '';
      if (ok && alt != null) { var dif = Math.round((alt - cota) / 10) * 10; d = mf(dif >= 0 ? MT.per : MT.sota, mn(Math.abs(dif))) + ' · '; }
      $('ms-cota-d').textContent = (ok ? d : MT.sense + ' · ') + z + (a.data ? ' · ' + mf(MT.imatge, mData(a.data)) : '');
    } else { $('ms-cota').textContent = '–'; $('ms-cota-d').textContent = ''; }   // fora de les zones: que no hi quedi la de la zona d'on véns
    if (window.Punt) {
      window.Punt.info(ll[0], ll[1], desatDe).then(function (o) {
        if (!M.obert || M.ult !== c) { return; }   // tancat, o ja hi ha una posició més nova
        $('ms-neu').textContent = MT.neuK[o.neu || 'nd'];
        $('ms-neu').className = o.neu ? 'ms-' + o.neu : '';
        $('ms-neu-d').textContent = o.neu && o.data ? mf(MT.imatge, mData(o.data)) : '';   // la data de la imatge que s'ha mirat, no la del dia que es va desar
        $('ms-pend').textContent = o.pend != null ? mn(o.pend) + '°' : '–';
        $('ms-or').textContent = (o.or || '') + (o.alt != null ? (o.or ? ' · ' : '') + mn(o.alt) + ' m' : '');
        var av = avis || (o.pmax >= 30 ? mf(MT.aTocar, mn(o.pmax)) : '');
        $('ms-avis').textContent = av ? (avis ? '⚠ ' : '') + av : ''; $('ms-avis').hidden = !av;
      }).catch(function () {});
    } else { $('ms-avis').textContent = avis ? '⚠ ' + avis : ''; $('ms-avis').hidden = !avis; }
  }
  function botoMode() {
    if (!MT || $('s-mode')) { return; }
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'm-comparteix s-mode'; b.id = 's-mode'; b.setAttribute('translate', 'no');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>' +
      '<span><b>' + esc(MT.boto) + '</b><small>' + esc(MT.botoD) + '</small></span>';
    b.addEventListener('click', obreMode);
    $('s-onsoc').parentNode.insertBefore(b, $('s-onsoc').nextSibling);
  }

  function iniciVisor() {
    if (!$('s-llista')) { return; }
    $('s-onsoc').addEventListener('click', onSoc);
    botoMode();
    var estat = function () { $('s-xarxa').textContent = navigator.onLine ? 'Amb connexió' : 'Sense connexió: fas servir les dades desades'; $('s-xarxa').classList.toggle('fora', !navigator.onLine); };
    window.addEventListener('online', estat); window.addEventListener('offline', estat); estat();
    if (!('caches' in window)) { $('s-nocau').hidden = false; }
    llista();
    var id = location.hash.slice(1);
    if (id && llegeix().some(function (x) { return x.id === id; })) { obre(id); }
  }

  window.Sortides = { llegeix: llegeix, desa: desa };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', function () { iniciMuntanya(); iniciVisor(); }); }
  else { iniciMuntanya(); iniciVisor(); }
})();
