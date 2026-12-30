/* La neu en xifres · service worker
 *
 * - Pàgines HTML i dades (dades/…): primer la xarxa, perquè sempre surtin les dades
 *   fresques; si no hi ha connexió, l'última còpia desada.
 * - Fitxers estàtics (CSS, JS, vendor/, icones, i18n/): primer la memòria cau. Els que
 *   porten ?v=… són immutables (cada canvi canvia la URL); els altres es tornen a demanar
 *   en segon pla (stale-while-revalidate).
 * - Res d'altres dominis (mapes de fons, XEMA, ICGC, GoatCounter, Earth Engine): no es toca.
 *
 * - Sortides desades (sortida.js): la memòria cau 'sortides' guarda la pàgina sortida.html, els seus
 *   fitxers, dades, relleu i el mapa topogràfic de l'ICGC de la zona. No es toca en actualitzar i es
 *   fa servir sempre com a últim recurs quan no hi ha xarxa (també per a les tessel·les de l'ICGC).
 *
 * - Avisos natius (avisos-web.js, de cronica.js i raco.js): ntfy.sh envia cada avís per Web Push; aquí es mostra com a
 *   notificació i, en tocar-la, s'obre la pàgina de l'avís. La memòria cau 'avisos' (no comença
 *   per neu-) guarda els temes per renovar la subscripció quan ntfy avisa que caducarà.
 *
 * - Últim estat sencer (app al mòbil, comu.js → app.js): un cop per imatge nova, la pàgina demana 'desa-estat' i aquí es
 *   desen la portada, A la muntanya, la crònica, les sortides, Clima i Hidrologia (amb els seus fitxers) i totes les dades que fan servir
 *   (JSON i la capa de neu sencera, també les peces de 20 m). Aquestes entrades no es retallen mai: sense cobertura
 *   l'app mostra sempre l'última imatge completa, no només les pàgines que s'havien obert.
 *
 * - Arrencada a l'instant (només l'app al mòbil, html.app-mobil; comu.js envia 'mode-app'): les pàgines i els JSON que ja
 *   són desats es serveixen de seguida i es tornen a demanar en segon pla. Si el servidor en té una versió diferent,
 *   s'avisa la pàgina ('dades-noves'), que es recarrega sola si encara no s'ha tocat o ofereix un botó. Quan s'han
 *   comprovat totes, 'al-dia'. Després d'un 'fresc' (la recàrrega), 20 s com abans: primer la xarxa, perquè tot
 *   sigui de la mateixa publicació. A l'ordinador no canvia res.
 *
 * - Temporades anteriors (dades/web/*_passat.<empremta>.json, dades-web.js): el nom canvia si canvia el contingut, així que
 *   la còpia desada és bona per sempre i no es torna a demanar. En desar-ne una de nova s'esborra l'antiga.
 *
 * Pàgines i dades es demanen amb cache: 'no-cache': el navegador pregunta sempre al servidor si
 * han canviat (resposta 304 si no), en lloc de fer servir la còpia HTTP de fins a 10 minuts de
 * GitHub Pages. Així una publicació nova arriba al mòbil (app instal·lada inclosa) a la primera.
 *
 * Quan canviïs aquest fitxer, puja VERSIO: en activar-se la versió nova s'esborren les
 * memòries cau antigues i les pàgines obertes passen a la nova sense fer res.
 */
var VERSIO = 'v26';
var CAU_SORTIDES = 'sortides';   // la gestiona sortida.js; no comença per neu-, així que no s'esborra
var CAU_ESTATIC = 'neu-estatic-' + VERSIO;
var CAU_PAGINES = 'neu-pagines-' + VERSIO;
var CAU_DADES = 'neu-dades-' + VERSIO;
var MAX_DADES = 200;     // entrades màximes de dades/ desades (mapes i JSON)
var MAX_PAGINES = 40;
var TEMPS_XARXA = 2500;  // ms abans de servir la còpia desada si la xarxa no respon
var CAU_PREF = 'app-pref';   // no comença per neu-: no s'esborra en pujar VERSIO

// Dades: també les de les regions (andorra/dades/, arago/dades/…). Es diuen sempre igual i es poden refer amb la mateixa data:
// encara que portin ?v=data no són immutables
var ES_DADES = /^(?:[a-z-]+\/)?dades\//;
// El relleu no canvia amb el temps: un cop baixat, no es torna a demanar. En una memòria a part, perquè una volta pel mapa 3D
// (centenars de peces de 12 kB) no expulsi la resta de dades. Si es torna a fer dades/relleu, puja RELLEU (docs/relleu.md)
var RELLEU = 2;
var CAU_RELLEU = 'neu-relleu-' + RELLEU;
var MAX_RELLEU = 700;
var ES_RELLEU = /^dades\/relleu\/(?!index\.json$)/;

var ARREL = new URL('./', self.location).pathname;   // /nivomarti/
var BASIQUES = ['./', 'manifest.webmanifest', 'img/app/icona-192.png', 'offline.html'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CAU_PAGINES).then(function (c) {
      return Promise.all(BASIQUES.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  var bones = [CAU_ESTATIC, CAU_PAGINES, CAU_DADES, CAU_RELLEU];
  // Les pàgines, les dades i els fitxers amb ?v= de la versió anterior passen a la nova abans d'esborrar-la:
  // si no, cada publicació deixaria l'app sense res per consultar fora de línia
  function passa(vella, nova, filtre) {
    return Promise.all([caches.open(vella), caches.open(nova)]).then(function (c) {
      return c[0].keys().then(function (ks) {
        return Promise.all(ks.filter(filtre).map(function (k) {
          return c[1].match(k).then(function (ja) {
            if (ja) { return; }
            return c[0].match(k).then(function (r) { if (r) { return c[1].put(k, r); } });
          });
        }));
      });
    }).catch(function () {});
  }
  e.waitUntil(
    caches.keys().then(function (noms) {
      var velles = noms.filter(function (n) { return n.indexOf('neu-') === 0 && bones.indexOf(n) < 0; });
      // La pàgina es pot recarregar just ara per dades noves i el 'fresc' l'ha rebut la versió vella: també primer la xarxa
      if (velles.length) { frescFins = Date.now() + 20000; }
      return Promise.all(velles.map(function (n) {
        if (n.indexOf('neu-pagines-') === 0) { return passa(n, CAU_PAGINES, function () { return true; }); }
        if (n.indexOf('neu-dades-') === 0) { return passa(n, CAU_DADES, function () { return true; }); }
        // De cada fitxer, només l'última versió desada (l'ordre de keys() és el d'inserció): la memòria no creix a cada ?v=
        if (n.indexOf('neu-estatic-') === 0) { return passa(n, CAU_ESTATIC, function (k, i, ks) {
          if (ES_DADES.test(new URL(k.url).pathname.slice(ARREL.length))) { return false; }   // fins a la v20, les imatges de les regions es desaven aquí
          var cami = k.url.split('?')[0];
          for (var j = i + 1; j < ks.length; j++) { if (ks[j].url.split('?')[0] === cami) { return false; } }
          return true;
        }); }
      })).then(function () { return Promise.all(velles.map(function (n) { return caches.delete(n); })); });
    }).then(function () { return self.clients.claim(); })
  );
});

// Les bàsiques (portada, offline.html…) no es retallen mai: sense elles l'app no s'obre fora de línia
var FIXES = BASIQUES.map(function (u) { return new URL(u, self.location).href; });
// Últim estat sencer: pàgines (per idioma) i dades que es desen juntes i no es retallen
var ESTAT_PAGINES = ['', 'muntanya.html', 'cronica.html', 'sortida.html', 'clima.html', 'hidrologia.html'];
var ESTAT_DADES = ['dades/actual.json', 'dades/avui.json', 'dades/llocs.json', 'dades/web/serie_ara.json', 'dades/zones.geojson',
  'dades/records.json', 'dades/refugis.json', 'dades/fusio.json', 'dades/timelapse/index.json', 'dades/web/perfils_ara.json',
  'dades/web/resum_ara.json', 'dades/clima/nadal.json', 'dades/validacio_productes.json', 'dades/avisos.json', 'dades/postal.json',
  'dades/cota/hipsometria.json', 'dades/relleu/index.json', 'dades/swe_alta.json',
  'dades/cerca.json', 'dades/croniques/index.json', 'dades/clima/indicadors.json', 'dades/episodis.json', 'dades/web/atles_ara.json'].concat((function (d) {
  // la temporada en curs de Clima i Aigua (comença l'octubre) i l'anterior, que Hidrologia demana juntes
  var a = d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1;
  return ['dades/clima/temporada_' + a + '.json', 'dades/clima/temporada_' + (a - 1) + '.json'];
})(new Date()));
var PASSAT = /^dades\/web\/([a-z]+_passat)\.[0-9a-f]+\.json$/;   // temporades anteriors: nom amb l'empremta del contingut
function esEstat(url) {
  var cami = new URL(url).pathname.slice(ARREL.length);
  if (PASSAT.test(cami) || /^dades\/((est\/)?mapa_neu_capa(\.png|_blanc\.(png|webp)|_lluny(_blau)?\.webp)|neu\/|est\/neu_)/.test(cami) || ESTAT_DADES.indexOf(cami) >= 0) { return true; }
  var cr = /^dades\/croniques\/(\d{4}-\d\d-\d\d)\.json$/.exec(cami);   // les cròniques de les últimes setmanes; les velles es retallen
  if (cr && Date.now() - Date.parse(cr[1]) < 21 * 864e5) { return true; }
  var pag = cami.replace(/^(es|en)\//, '').replace(/index\.html$/, '');
  return ESTAT_PAGINES.indexOf(pag) >= 0;
}
function retalla(nom, max) {
  return caches.open(nom).then(function (c) {
    return c.keys().then(function (k) {
      k = k.filter(function (r) { return FIXES.indexOf(r.url) < 0 && !esEstat(r.url); });
      if (k.length > max) {
        return Promise.all(k.slice(0, k.length - max).map(function (r) { return c.delete(r); }));
      }
    });
  }).catch(function () {});
}

// Clau sense ?revisio=… ni altres paràmetres de pàgina, perquè no s'acumulin còpies
function clauPagina(req) {
  var u = new URL(req.url);
  u.search = '';
  u.hash = '';
  u.pathname = u.pathname.replace(/\/index\.html$/, '/');   // la portada es desa amb «/»
  return u.href;
}

// GitHub Pages reparteix cada publicació des de molts servidors i no canvien tots al mateix segon. Tots els fitxers d'una
// publicació porten (amb pocs segons de diferència) la mateixa Last-Modified: així es veu si una resposta és d'una d'anterior
var MARGE_PUB = 120000, pubPagines = 0;   // pubPagines: publicació de la pàgina més nova rebuda
function publicada(r) { return Date.parse(r.headers.get('last-modified') || '') || 0; }
function anterior(r, t) { var p = publicada(r); return p > 0 && p < t - MARGE_PUB; }
// Desa un CSS, un JS o una imatge. Si és més antic que la pàgina que el demana, pot ser el contingut vell amb el ?v= nou:
// es desa igualment (sense cobertura fa falta), però amb una marca, i el proper cop es torna a demanar
function desaEstatic(c, clau, r) {
  if (!anterior(r, pubPagines)) { return c.put(clau, r); }
  var h = new Headers(r.headers); h.set('x-dubtos', '1');
  return r.blob().then(function (b) { return c.put(clau, new Response(b, { status: 200, headers: h })); });
}
function dubtos(r) { return r.headers.get('x-dubtos') === '1'; }

// Demana la versió del servidor saltant-se la memòria HTTP (revalida amb ETag: barat si no ha canviat)
function revalida(req) {
  if (req.mode === 'navigate') {
    // Una petició de navegació no es pot copiar amb opcions noves: es fa per URL
    // (si hi ha redirecció, la petició original: una navegació no accepta respostes redirigides)
    return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
      if (r.ok) { pubPagines = Math.max(pubPagines, publicada(r)); }
      return r.redirected ? fetch(req) : r;
    });
  }
  return fetch(new Request(req, { cache: 'no-cache' }));
}

// Temporades anteriors: la còpia desada, sense preguntar al servidor. Si no hi és i no hi ha xarxa, la d'abans (encara val).
function germanes(c, url) {
  var nom = PASSAT.exec(new URL(url).pathname.slice(ARREL.length))[1];
  return c.keys().then(function (ks) {
    return ks.filter(function (k) { var m = PASSAT.exec(new URL(k.url).pathname.slice(ARREL.length)); return m && m[1] === nom && k.url !== url; });
  });
}
function desaPassat(c, url, r) {
  return c.put(url, r).then(function () { return germanes(c, url); }).then(function (ks) { return Promise.all(ks.map(function (k) { return c.delete(k); })); });
}
function passat(req, e) {
  return caches.open(CAU_DADES).then(function (c) {
    return c.match(req.url).then(function (desat) {
      if (desat) { return desat; }
      return fetch(req).then(function (r) {
        if (r && r.ok && r.type === 'basic') { e.waitUntil(desaPassat(c, req.url, r.clone()).catch(function () {})); }
        return r;
      }, function (err) {
        return deSortides(req.url).then(function (r) { return r || germanes(c, req.url).then(function (ks) { return ks.length ? c.match(ks[0]) : null; }); })
          .then(function (r) { if (r) { return r; } throw err; });
      });
    });
  });
}

// Relleu: la còpia desada, de seguida. Si té més d'un mes, es renova en segon pla per a la propera vegada.
var retallant = 0;
function relleu(req, e) {
  return caches.open(CAU_RELLEU).catch(function () { return null; }).then(function (c) {
    if (!c) { return fetch(req); }
    return c.match(req.url).then(function (desat) {
      if (desat && Date.now() - Date.parse(desat.headers.get('date')) < 30 * 864e5) { return desat; }
      var xarxa = fetch(req).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          e.waitUntil(c.put(req.url, r.clone()).then(function () {
            if (Date.now() - retallant < 10000) { return; }   // arriben de cent en cent: no cal comptar-les a cada una
            retallant = Date.now();
            return retalla(CAU_RELLEU, MAX_RELLEU);
          }).catch(function () {}));
        }
        return r;
      });
      if (desat) { e.waitUntil(xarxa.catch(function () {})); return desat; }
      return xarxa.catch(function (err) {   // també les còpies que han deixat a CAU_DADES la versió anterior i la primera visita (desa-pagina)
        return caches.match(req.url).then(function (r) { if (r) { return r; } throw err; });
      });
    });
  });
}

function xarxaPrimer(req, cau, max, clau, e) {
  var xarxa = revalida(req).catch(function () { return fetch(req); }).then(function (r) {
    if (r && r.ok && r.type === 'basic') {
      var copia = r.clone();
      e.waitUntil(caches.open(cau).then(function (c) {
        return c.put(clau, copia);
      }).then(function () { return retalla(cau, max); }));
    }
    return r;
  });
  var desat = function () {
    return caches.open(cau).then(function (c) { return c.match(clau); }).then(function (r) { return r || deSortides(clau); });
  };
  // Si la xarxa falla o triga massa, l'última còpia desada (si n'hi ha)
  return new Promise(function (resol, rebutja) {
    var fet = false;
    // cache: 'reload' vol la versió del servidor: la còpia desada només si no hi ha xarxa, no perquè trigui
    var t = req.cache === 'reload' ? 0 : setTimeout(function () {
      desat().then(function (r) { if (r && !fet) { fet = true; resol(r); } });
    }, TEMPS_XARXA);
    xarxa.then(function (r) {
      clearTimeout(t);
      if (!fet) { fet = true; resol(r); }
    }, function (err) {
      clearTimeout(t);
      desat().then(function (r) {
        if (fet) { return; }
        fet = true;
        if (r) { resol(r); } else { rebutja(err); }
      });
    });
  });
}

// Últim recurs: el que s'ha desat per a una sortida sense cobertura
function deSortides(clau) {
  return caches.open(CAU_SORTIDES).then(function (c) { return c.match(clau); }).catch(function () { return undefined; });
}

// ---- Arrencada a l'instant (app al mòbil) ----
var modeApp = null;          // null = encara no llegit de CAU_PREF
var frescFins = 0;           // després d'una recàrrega per dades noves, primer la xarxa fins aquí
var pendents = {};           // clientId -> {n: comprovacions en curs, canvi: bool, t: temporitzador}
function llegeixMode() {
  if (modeApp !== null) { return Promise.resolve(modeApp); }
  return caches.open(CAU_PREF).then(function (c) { return c.match('mode-app'); })
    .then(function (r) { return r ? r.text() : '0'; }).then(function (t) { modeApp = t === '1'; return modeApp; })
    .catch(function () { modeApp = false; return false; });
}
function client(id) {
  // La pàgina nova encara no existeix quan arriba la seva navegació: s'hi torna fins a 4 s
  return new Promise(function (resol) {
    var n = 0;
    (function prova() {
      if (!id) { return resol(null); }
      self.clients.get(id).then(function (c) {
        if (c || ++n > 20) { resol(c || null); } else { setTimeout(prova, 200); }
      }, function () { resol(null); });
    })();
  });
}
function avisa(id, m) { return client(id).then(function (c) { if (c) { c.postMessage(m); } }); }
function comenca(id) {
  var p = pendents[id] || (pendents[id] = { n: 0, canvi: false, error: false, t: 0 });
  p.n++; clearTimeout(p.t);
}
function acaba(id, canvi, e, error) {
  var p = pendents[id]; if (!p) { return; }
  p.n--;
  if (error) { p.error = true; }
  if (canvi && !p.canvi) { p.canvi = true; e.waitUntil(avisa(id, { tipus: 'dades-noves' })); }
  if (p.n <= 0) {
    // Quan fa 1,5 s que no en queda cap (la pàgina encara pot demanar més JSON), la pàgina és al dia
    p.t = setTimeout(function () {
      if (p.n <= 0 && pendents[id] === p) { delete pendents[id]; if (!p.canvi) { avisa(id, { tipus: p.error ? 'sense-xarxa' : 'al-dia' }); } }
    }, 1500);
  }
}
function igual(a, b) {
  return Promise.all([a.arrayBuffer(), b.clone().arrayBuffer()]).then(function (x) {
    if (x[0].byteLength !== x[1].byteLength) { return false; }
    var u = new Uint8Array(x[0]), v = new Uint8Array(x[1]);
    for (var i = 0; i < u.length; i++) { if (u[i] !== v[i]) { return false; } }
    return true;
  });
}
// Còpia desada al moment; la xarxa, en segon pla. compara: avisar la pàgina si el servidor en té una altra versió.
function desatPrimer(req, cau, max, clau, e, id, compara, navegacio) {
  return caches.open(cau).then(function (c) {
    return c.match(clau).then(function (desat) {
      if (!desat) { return null; }
      if (navegacio) { e.waitUntil(avisa(id, { tipus: 'des-de-desat', data: desat.headers.get('date') || '' })); }
      comenca(id);
      var pubDesat = publicada(desat);
      var vell = compara ? desat.clone() : null;   // la pàgina se'n queda el cos: es copia abans
      var feina = revalida(req).then(function (r) {
        if (!r || !r.ok || r.type !== 'basic') { acaba(id, false, e, true); return; }
        if (anterior(r, pubDesat)) { acaba(id, false, e); return; }   // un servidor endarrerit: la desada és més nova
        return (vell ? igual(vell, r) : Promise.resolve(true)).then(function (iguals) {
          return c.put(clau, r).then(function () { return retalla(cau, max); }).then(function () { acaba(id, !iguals, e); });
        });
      }).catch(function () { acaba(id, false, e, true); });
      e.waitUntil(feina);
      return desat;
    });
  }).catch(function () { return null; });
}
function arrencada(req, e, tipus) {
  if (Date.now() < frescFins || (self.navigator && self.navigator.onLine === false)) { return Promise.resolve(null); }
  return llegeixMode().then(function (si) {
    if (!si) { return null; }
    if (tipus === 'pagina') {
      return desatPrimer(req, CAU_PAGINES, MAX_PAGINES, clauPagina(req), e, e.resultingClientId || e.clientId, true, req.mode === 'navigate');
    }
    // Dades: es comparen totes, també les imatges i capes (es poden refer amb la mateixa data i el mateix ?v=)
    return desatPrimer(req, CAU_DADES, MAX_DADES, req.url, e, e.clientId, true, false);
  });
}

function pagina(req, e) {
  var clau = clauPagina(req);
  return xarxaPrimer(req, CAU_PAGINES, MAX_PAGINES, clau, e).catch(function () {
    // Sense xarxa i sense còpia d'aquesta pàgina: avís de fora de línia (amb enllaç a la portada)
    return caches.open(CAU_PAGINES).then(function (c) {
      return c.match(new URL('offline.html', self.location).href);
    }).then(function (r) {
      return r || new Response('Sense connexió', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    });
  });
}

function estatic(req, e) {
  var immutable = /[?&]v=/.test(req.url);   // vendor/ sense ?v=: es revalida en segon pla com la resta
  return caches.open(CAU_ESTATIC).then(function (c) {
    return c.match(req).then(function (desat) {
      var dubte = !!desat && dubtos(desat);
      if (desat && immutable && !dubte) { return desat; }   // ?v=: no cal tornar-lo a demanar
      var xarxa = (dubte ? revalida(req) : fetch(req)).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          e.waitUntil(desaEstatic(c, req, r.clone()).catch(function () {}));
        }
        return r;
      });
      if (dubte) {   // primer la xarxa; si falla o triga, el desat
        return Promise.race([xarxa, new Promise(function (ok) { setTimeout(ok, TEMPS_XARXA); })])
          .then(function (r) { return r && r.ok ? r : desat; }, function () { return desat; });
      }
      if (desat) {
        e.waitUntil(xarxa.catch(function () {}));
        return desat;
      }
      return xarxa.catch(function (err) {
        // Sense xarxa: qualsevol còpia desada (p. ex. la icona de offline.html és a neu-pagines) o la d'una sortida
        return caches.match(req.url).then(function (r) { return r || deSortides(req.url); })
          // En pujar VERSIO només passa l'última ?v= de cada fitxer: una pàgina desada abans en demana una que ja no hi és
          .then(function (r) { return r || caches.match(req.url, { ignoreSearch: true }); })
          .then(function (r) { if (r) { return r; } throw err; });
      });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') { return; }
  var u = new URL(req.url);
  // Mapa topogràfic de l'ICGC: xarxa i, si no n'hi ha, les tessel·les desades per a una sortida
  if (u.hostname === 'geoserveis.icgc.cat') {
    e.respondWith(fetch(req).catch(function (err) {
      return deSortides(req.url).then(function (r) { if (r) { return r; } throw err; });
    }));
    return;
  }
  // Altres dominis (APIs, comptador, Earth Engine): el navegador fa la seva
  if (u.origin !== self.location.origin || u.pathname.indexOf(ARREL) !== 0) { return; }
  if (req.headers.has('range')) { return; }
  var cami = u.pathname.slice(ARREL.length);
  if (cami === 'sw.js') { return; }
  // CSV de descàrrega (dades/csv/): el navegador els baixa directament, sense desar-los a la memòria cau
  // (si no, «totes les temporades» ompliria la cau de dades amb 27 fitxers i n'expulsaria els mapes)
  if (/^dades\/csv\//.test(cami)) { return; }

  if (req.mode === 'navigate' || /\.html?$/.test(cami) || cami === '' || /\/$/.test(cami)) {
    e.respondWith(arrencada(req, e, 'pagina').then(function (r) { return r || pagina(req, e); }));
  } else if (PASSAT.test(cami)) {
    e.respondWith(passat(req, e));
  } else if (ES_RELLEU.test(cami)) {
    e.respondWith(relleu(req, e));
  } else if (ES_DADES.test(cami) || /\.(json|geojson|csv|webmanifest)$/.test(cami) || /^img\/(og|story)/.test(cami)) {
    // Les dades es diuen sempre igual i canvien cada setmana: primer la xarxa (a l'app, la còpia desada i la xarxa en segon pla)
    // cache: 'reload' (les xifres d'una story o d'una targeta): sempre la xarxa, mai la còpia desada de l'arrencada
    var dada = ES_DADES.test(cami) && !/\.csv$/.test(cami) && req.cache !== 'reload';
    e.respondWith((dada ? arrencada(req, e, 'dades') : Promise.resolve(null)).then(function (r) {
      return r || xarxaPrimer(req, CAU_DADES, MAX_DADES, req.url, e);
    }));
  } else if (/\.(css|m?js|png|jpe?g|svg|webp|gif|ico|woff2?)$/.test(cami)) {
    e.respondWith(estatic(req, e));
  }
});

// Primera visita (comu.js): la pàgina i els fitxers que es van baixar abans que hi hagués service worker
self.addEventListener('message', function (e) {
  var m = e.data;
  if (!m || m.tipus !== 'desa-pagina' || !Array.isArray(m.urls)) { return; }
  e.waitUntil(Promise.all(m.urls.slice(0, 80).map(function (s) {
    var u; try { u = new URL(s); } catch (err) { return null; }
    if (u.origin !== self.location.origin || u.pathname.indexOf(ARREL) !== 0) { return null; }
    var cami = u.pathname.slice(ARREL.length), cau, clau;
    if (cami === 'sw.js' || /^dades\/csv\//.test(cami)) { return null; }
    if (/\.html?$/.test(cami) || cami === '' || /\/$/.test(cami)) { cau = CAU_PAGINES; u.hash = ''; clau = clauPagina({ url: u.href }); }
    else if (ES_RELLEU.test(cami)) { cau = CAU_RELLEU; u.hash = ''; clau = u.href; }
    else if (ES_DADES.test(cami) || /\.(json|geojson|csv|webmanifest)$/.test(cami)) { cau = CAU_DADES; u.hash = ''; clau = u.href; }
    else if (/\.(css|m?js|png|jpe?g|svg|webp|gif|ico|woff2?)$/.test(cami)) { cau = CAU_ESTATIC; u.hash = ''; clau = u.href; }
    else { return null; }
    return caches.open(cau).then(function (c) {
      return c.match(clau).then(function (ja) {
        if (ja) { return; }
        return fetch(u.href).then(function (r) { if (r && r.ok && r.type === 'basic') { return c.put(clau, r); } });
      });
    }).catch(function () {});
  })));
});

// App al mòbil (app.js): l'últim estat sencer per consultar-lo sense cobertura. m.llengua = '', 'es/' o 'en/'.
// Es fa en segon pla i d'un en un (sense saturar la connexió); si alguna cosa falla, es queda la còpia anterior.
function desaEstat(llengua) {
  var abs = function (u) { return new URL(u, self.location).href; };
  var feina = [], comu = '';
  function guarda(cau, clau, url) {
    return fetch(new Request(url, { cache: 'no-cache' })).then(function (r) {
      if (!r || !r.ok || r.type !== 'basic') { return null; }
      return caches.open(cau).then(function (c) { return c.put(clau, r.clone()).then(function () { return r; }); });
    }).catch(function () { return null; });
  }
  function estatic(url) {
    return caches.open(CAU_ESTATIC).then(function (c) {
      return c.match(url).then(function (ja) { if (ja && !dubtos(ja)) { return; } return fetch(url, { cache: ja ? 'no-cache' : 'default' }).then(function (r) { if (r && r.ok && r.type === 'basic') { return desaEstatic(c, url, r); } }); });
    }).catch(function () {});
  }
  // Pàgines: i els seus CSS i JS (els ?v= de la pàgina d'avui; la <base> de les pàgines es/ en/ apunta a l'arrel)
  ESTAT_PAGINES.forEach(function (p) {
    var url = abs((llengua + p) || './');
    feina.push(function () {
      return guarda(CAU_PAGINES, clauPagina({ url: url }), url).then(function (r) {
        if (!r) { return; }
        return r.text().then(function (h) {
          var b = /<base href="([^"]*)"/.exec(h), base = new URL(b ? b[1] : './', url).href, urls = [], m, re = /(?:src|href)="([^"#]+\.(?:css|js)(?:\?v=[^"]*)?)"/g;
          while ((m = re.exec(h))) { var u = new URL(m[1], base); if (u.origin === self.location.origin && u.pathname.indexOf(ARREL) === 0) { urls.push(u.href); if (u.pathname === ARREL + 'comu.js') { comu = u.href; } } }
          pubPagines = Math.max(pubPagines, publicada(r));
          return urls.filter(function (u, i) { return urls.indexOf(u) === i; }).reduce(function (pr, u) { return pr.then(function () { return estatic(u); }); }, Promise.resolve());
        });
      });
    });
  });
  // Els scripts que comu.js demana ell mateix (el cercador i les funcions de l'app): no surten a l'HTML i, si la connexió es perdia
  // abans que el navegador estigués lliure per baixar-los, no quedaven desats
  feina.push(function () {
    return caches.open(CAU_ESTATIC).then(function (c) { return c.match(comu); }).then(function (r) { return r ? r.text() : ''; }).then(function (t) {
      return Promise.all((t.match(/'[a-z0-9-]+\.js\?v=[^']+'/g) || []).map(function (x) { return estatic(abs(x.slice(1, -1))); }));
    });
  });
  // L'última crònica (la primera de l'índex): sense ella, la pàgina s'obre buida
  feina.push(function () {
    return guarda(CAU_DADES, abs('dades/croniques/index.json'), abs('dades/croniques/index.json')).then(function (r) { return r ? r.json() : null; }).then(function (ix) {
      if (ix && ix[0] && ix[0].data) { var u = abs('dades/croniques/' + ix[0].data + '.json'); return guarda(CAU_DADES, u, u); }
    });
  });
  // Dades: els JSON i, de l'actual.json, la capa de neu sencera amb el mateix ?v= que demana el mapa (comu.js capaNeu: m.v, l'empremta, o la data)
  // (dels *_ara.json, també el fitxer de temporades anteriors que diuen, si encara no hi és)
  ESTAT_DADES.forEach(function (d) {
    var u = abs(d);
    feina.push(function () {
      return guarda(CAU_DADES, u, u).then(function (r) { return r && /_ara\.json$/.test(d) ? r.json() : null; }).then(function (a) {
        if (!a || !a.passat) { return; }
        var p = abs(a.passat);
        return caches.open(CAU_DADES).then(function (c) {
          return c.match(p).then(function (ja) { return ja ? null : fetch(p).then(function (r) { if (r && r.ok && r.type === 'basic') { return desaPassat(c, p, r); } }); });
        });
      });
    });
  });
  feina.push(function () {
    return caches.open(CAU_DADES).then(function (c) { return c.match(abs('dades/actual.json')); }).then(function (r) { return r ? r.json() : null; }).then(function (a) {
      var m = a && (a.est && a.est.mapa || a.mapa); if (!m || !m.capes) { return; }   // la capa que pinta la portada (index.html capaNeu)
      var v = '?v=' + encodeURIComponent(m.v || m.data), llista = [m.capes.neu, m.capes.neu_blanc, m.capes.neu_lluny, m.capes.neu_lluny_blau].concat((m.capes.neu_parts || []).map(function (p) { return p.fitxer; }))
        .filter(Boolean).map(function (f) { return abs(f + v); });
      return llista.reduce(function (pr, u) {
        return pr.then(function () {
          return caches.open(CAU_DADES).then(function (c) {
            return c.match(u).then(function (ja) { return ja || guarda(CAU_DADES, u, u); }).then(function () {
              // Les còpies d'imatges anteriors del mateix fitxer ja no calen (no es retallen soles)
              return c.keys().then(function (ks) {
                var cami = u.split('?')[0];
                return Promise.all(ks.filter(function (k) { return k.url !== u && k.url.split('?')[0] === cami; }).map(function (k) { return c.delete(k); }));
              });
            });
          });
        });
      }, Promise.resolve());
    }).catch(function () {});
  });
  return feina.reduce(function (pr, f) { return pr.then(f).catch(function () {}); }, Promise.resolve());
}
self.addEventListener('message', function (e) {
  var m = e.data;
  if (!m) { return; }
  if (m.tipus === 'mode-app') {
    var si = !!m.si;
    if (si === modeApp) { return; }
    modeApp = si;
    e.waitUntil(caches.open(CAU_PREF).then(function (c) { return c.put('mode-app', new Response(si ? '1' : '0')); }).catch(function () {}));
    return;
  }
  if (m.tipus === 'fresc') { frescFins = Date.now() + 20000; if (e.ports && e.ports[0]) { e.ports[0].postMessage(1); } return; }
  if (m.tipus !== 'desa-estat' || ['', 'es/', 'en/'].indexOf(m.llengua) < 0) { return; }
  e.waitUntil(desaEstat(m.llengua).then(function () {
    if (e.source && e.source.postMessage) { e.source.postMessage({ tipus: 'estat-desat' }); }
  }));
});

// ---- Avisos natius (Web Push: servidor propi o, mentre dura el canvi, ntfy.sh; avisos-web.js) ----
// El navegador ha canviat la subscripció pel seu compte: es refà amb la mateixa clau i es torna a donar d'alta
self.addEventListener('pushsubscriptionchange', function (e) {
  e.waitUntil(caches.open('avisos').then(function (c) { return c.match('config'); }).then(function (r) { return r ? r.json() : null; }).then(function (cfg) {
    if (!cfg || !cfg.propi || !cfg.clau) { return; }
    var b = atob(cfg.clau.replace(/-/g, '+').replace(/_/g, '/')), k = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) { k[i] = b.charCodeAt(i); }
    return self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }).then(function (sub) {
      var j = sub.toJSON();
      return fetch(cfg.servidor + '/alta', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, temes: cfg.temes }) });
    });
  }).catch(function () {}));
});
function renovaAvisos() {
  return caches.open('avisos').then(function (c) { return c.match('config'); }).then(function (r) {
    if (!r) { return; }
    return r.json().then(function (cfg) {
      if (cfg.propi) { return; }   // només ntfy.sh fa caducar les subscripcions
      return self.registration.pushManager.getSubscription().then(function (sub) {
        if (!sub) { return; }
        var j = sub.toJSON();
        return fetch(cfg.servidor + '/v1/webpush', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: cfg.temes || [cfg.tema] }) })
          .then(function (r) {
            if (!r.ok) { return; }   // no s'ha renovat: es deixa la data vella perquè la pàgina ho torni a provar
            cfg.quan = Date.now();
            return caches.open('avisos').then(function (c) { return c.put('config', new Response(JSON.stringify(cfg))); });
          });
      });
    });
  }).catch(function () {});
}

// Un avís només pot obrir pàgines d'aquest web i dur la nostra icona
function propi(u, perDefecte) {
  if (!u) { return perDefecte; }   // new URL(undefined) donaria …/undefined
  try { var x = new URL(u, self.location.href); if (x.origin === self.location.origin) { return x.href; } } catch (err) { /* adreça no vàlida */ }
  return perDefecte;
}

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  if (d.event === 'subscription_expiring') { e.waitUntil(renovaAvisos()); return; }
  var m = d.message || {};
  if (d.event && d.event !== 'message') { return; }
  var icona = new URL('img/app/icona-192.png', self.location).href;
  var url = propi(m.click, new URL('cronica.html#avisos', self.location).href);
  var quan = m.time ? m.time * 1000 : Date.now();
  // Un sol avís per tema i dia: si l'aparell rep el mateix avís pel tema general i pel del racó (o la previsió
  // creix), el nou substitueix l'anterior en lloc d'apilar-ne dos. Només torna a sonar si l'anterior té més de 15 min.
  var tag = url + '|' + new Date(quan).toISOString().slice(0, 10);
  e.waitUntil(self.registration.getNotifications({ tag: tag }).catch(function () { return []; }).then(function (v) {
    var recent = v.some(function (n) { return n.data && Date.now() - (n.data.t || 0) < 15 * 60e3; });
    return self.registration.showNotification(m.title || 'La neu en xifres', {
      body: m.message || '',
      icon: propi(m.icon, icona),
      badge: new URL('img/app/insignia-96.png', self.location).href,   // monocrom: a Android la icona de color sortia com un quadrat blanc
      tag: tag,
      renotify: v.length > 0 && !recent,
      timestamp: quan,
      data: { url: url, t: Date.now() }
    });
  }).then(function () {
    // Avís de prova (Avisos, a la crònica): la pàgina oberta sap que ha arribat de debò
    if (!/[?&]avis=prova/.test(url)) { return; }
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (l) {
      l.forEach(function (c) { c.postMessage({ tipus: 'avis-prova', url: url }); });
    });
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = propi(e.notification.data && e.notification.data.url, new URL('./', self.location).href);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (llista) {
    for (var i = 0; i < llista.length; i++) {
      if (llista[i].url === url && 'focus' in llista[i]) { return llista[i].focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
