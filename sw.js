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
 *   desen la portada, A la muntanya, la crònica i les sortides (amb els seus fitxers) i totes les dades que fan servir
 *   (JSON i la capa de neu sencera, també les peces de 20 m). Aquestes entrades no es retallen mai: sense cobertura
 *   l'app mostra sempre l'última imatge completa, no només les pàgines que s'havien obert.
 *
 * Pàgines i dades es demanen amb cache: 'no-cache': el navegador pregunta sempre al servidor si
 * han canviat (resposta 304 si no), en lloc de fer servir la còpia HTTP de fins a 10 minuts de
 * GitHub Pages. Així una publicació nova arriba al mòbil (app instal·lada inclosa) a la primera.
 *
 * Quan canviïs aquest fitxer, puja VERSIO: en activar-se la versió nova s'esborren les
 * memòries cau antigues i les pàgines obertes passen a la nova sense fer res.
 */
var VERSIO = 'v14';
var CAU_SORTIDES = 'sortides';   // la gestiona sortida.js; no comença per neu-, així que no s'esborra
var CAU_ESTATIC = 'neu-estatic-' + VERSIO;
var CAU_PAGINES = 'neu-pagines-' + VERSIO;
var CAU_DADES = 'neu-dades-' + VERSIO;
var MAX_DADES = 120;     // entrades màximes de dades/ desades (mapes i JSON)
var MAX_PAGINES = 40;
var TEMPS_XARXA = 2500;  // ms abans de servir la còpia desada si la xarxa no respon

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
  var bones = [CAU_ESTATIC, CAU_PAGINES, CAU_DADES];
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
      return Promise.all(velles.map(function (n) {
        if (n.indexOf('neu-pagines-') === 0) { return passa(n, CAU_PAGINES, function () { return true; }); }
        if (n.indexOf('neu-dades-') === 0) { return passa(n, CAU_DADES, function () { return true; }); }
        // De cada fitxer, només l'última versió desada (l'ordre de keys() és el d'inserció): la memòria no creix a cada ?v=
        if (n.indexOf('neu-estatic-') === 0) { return passa(n, CAU_ESTATIC, function (k, i, ks) {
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
var ESTAT_DADES = ['dades/actual.json', 'dades/avui.json', 'dades/llocs.json', 'dades/serie.json', 'dades/zones.geojson',
  'dades/records.json', 'dades/refugis.json', 'dades/fusio.json', 'dades/timelapse/index.json', 'dades/perfils.json',
  'dades/clima/resum.json', 'dades/clima/nadal.json', 'dades/validacio_productes.json', 'dades/avisos.json', 'dades/postal.json',
  'dades/cota/hipsometria.json', 'dades/relleu/index.json', 'dades/swe_alta.json',
  // la temporada en curs de Clima i Aigua (comença l'octubre)
  'dades/clima/temporada_' + (function (d) { return d.getMonth() >= 9 ? d.getFullYear() : d.getFullYear() - 1; })(new Date()) + '.json'];
function esEstat(url) {
  var cami = new URL(url).pathname.slice(ARREL.length);
  if (/^dades\/(mapa_neu_capa(_blanc)?\.png|neu\/)/.test(cami) || ESTAT_DADES.indexOf(cami) >= 0) { return true; }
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
  return u.href;
}

// Demana la versió del servidor saltant-se la memòria HTTP (revalida amb ETag: barat si no ha canviat)
function revalida(req) {
  if (req.mode === 'navigate') {
    // Una petició de navegació no es pot copiar amb opcions noves: es fa per URL
    // (si hi ha redirecció, la petició original: una navegació no accepta respostes redirigides)
    return fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
      return r.redirected ? fetch(req) : r;
    });
  }
  return fetch(new Request(req, { cache: 'no-cache' }));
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
    var t = setTimeout(function () {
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
      if (desat && immutable) { return desat; }   // ?v=: no cal tornar-lo a demanar
      var xarxa = fetch(req).then(function (r) {
        if (r && r.ok && r.type === 'basic') {
          e.waitUntil(c.put(req, r.clone()).catch(function () {}));
        }
        return r;
      });
      if (desat) {
        e.waitUntil(xarxa.catch(function () {}));
        return desat;
      }
      return xarxa.catch(function (err) {
        // Sense xarxa: qualsevol còpia desada (p. ex. la icona de offline.html és a neu-pagines) o la d'una sortida
        return caches.match(req.url).then(function (r) { return r || deSortides(req.url); }).then(function (r) { if (r) { return r; } throw err; });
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

  if (req.mode === 'navigate' || /\.html?$/.test(cami) || cami === '' || /\/$/.test(cami)) {
    e.respondWith(pagina(req, e));
  } else if (/^dades\//.test(cami) || /\.(json|geojson|csv|webmanifest)$/.test(cami) || /^img\/(og|story)/.test(cami)) {
    // Les dades es diuen sempre igual i canvien cada setmana: primer la xarxa
    e.respondWith(xarxaPrimer(req, CAU_DADES, MAX_DADES, req.url, e));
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
    if (cami === 'sw.js') { return null; }
    if (/\.html?$/.test(cami) || cami === '' || /\/$/.test(cami)) { cau = CAU_PAGINES; u.hash = ''; clau = clauPagina({ url: u.href }); }
    else if (/^dades\//.test(cami) || /\.(json|geojson|csv|webmanifest)$/.test(cami)) { cau = CAU_DADES; u.hash = ''; clau = u.href; }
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
  var feina = [];
  function guarda(cau, clau, url) {
    return fetch(new Request(url, { cache: 'no-cache' })).then(function (r) {
      if (!r || !r.ok || r.type !== 'basic') { return null; }
      return caches.open(cau).then(function (c) { return c.put(clau, r.clone()).then(function () { return r; }); });
    }).catch(function () { return null; });
  }
  function estatic(url) {
    return caches.open(CAU_ESTATIC).then(function (c) {
      return c.match(url).then(function (ja) { if (ja) { return; } return fetch(url).then(function (r) { if (r && r.ok && r.type === 'basic') { return c.put(url, r); } }); });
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
          while ((m = re.exec(h))) { var u = new URL(m[1], base); if (u.origin === self.location.origin && u.pathname.indexOf(ARREL) === 0) { urls.push(u.href); } }
          return urls.filter(function (u, i) { return urls.indexOf(u) === i; }).reduce(function (pr, u) { return pr.then(function () { return estatic(u); }); }, Promise.resolve());
        });
      });
    });
  });
  // Dades: els JSON i, de l'actual.json, la capa de neu sencera amb el mateix ?v= que demana el mapa (comu.js capaNeu)
  ESTAT_DADES.forEach(function (d) { var u = abs(d); feina.push(function () { return guarda(CAU_DADES, u, u); }); });
  feina.push(function () {
    return caches.open(CAU_DADES).then(function (c) { return c.match(abs('dades/actual.json')); }).then(function (r) { return r ? r.json() : null; }).then(function (a) {
      var m = a && a.mapa; if (!m || !m.capes) { return; }
      var v = '?v=' + encodeURIComponent(m.data), llista = [m.capes.neu, m.capes.neu_blanc].concat((m.capes.neu_parts || []).map(function (p) { return p.fitxer; }))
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
  if (!m || m.tipus !== 'desa-estat' || ['', 'es/', 'en/'].indexOf(m.llengua) < 0) { return; }
  e.waitUntil(desaEstat(m.llengua).then(function () {
    if (e.source && e.source.postMessage) { e.source.postMessage({ tipus: 'estat-desat' }); }
  }));
});

// ---- Avisos natius (Web Push via ntfy.sh) ----
function renovaAvisos() {
  return caches.open('avisos').then(function (c) { return c.match('config'); }).then(function (r) {
    if (!r) { return; }
    return r.json().then(function (cfg) {
      return self.registration.pushManager.getSubscription().then(function (sub) {
        if (!sub) { return; }
        var j = sub.toJSON();
        return fetch(cfg.servidor + '/v1/webpush', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: cfg.temes || [cfg.tema] }) })
          .then(function () {
            cfg.quan = Date.now();
            return caches.open('avisos').then(function (c) { return c.put('config', new Response(JSON.stringify(cfg))); });
          });
      });
    });
  }).catch(function () {});
}

self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = {}; }
  if (d.event === 'subscription_expiring') { e.waitUntil(renovaAvisos()); return; }
  var m = d.message || {};
  if (d.event && d.event !== 'message') { return; }
  var icona = new URL('img/app/icona-192.png', self.location).href;
  var url = m.click || new URL('cronica.html#avisos', self.location).href;
  var quan = m.time ? m.time * 1000 : Date.now();
  // Un sol avís per tema i dia: si l'aparell rep el mateix avís pel tema general i pel del racó (o la previsió
  // creix), el nou substitueix l'anterior en lloc d'apilar-ne dos. Només torna a sonar si l'anterior té més de 15 min.
  var tag = url + '|' + new Date(quan).toISOString().slice(0, 10);
  e.waitUntil(self.registration.getNotifications({ tag: tag }).catch(function () { return []; }).then(function (v) {
    var recent = v.some(function (n) { return n.data && Date.now() - (n.data.t || 0) < 15 * 60e3; });
    return self.registration.showNotification(m.title || 'La neu en xifres', {
      body: m.message || '',
      icon: m.icon || icona,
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
  var url = (e.notification.data && e.notification.data.url) || new URL('./', self.location).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (llista) {
    for (var i = 0; i < llista.length; i++) {
      if (llista[i].url === url && 'focus' in llista[i]) { return llista[i].focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
