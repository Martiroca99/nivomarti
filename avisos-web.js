// Avisos natius (Web Push) compartits: un sol permís i una sola subscripció per aparell, amb tots els temes de ntfy
// que l'usuari ha triat (els avisos generals de cronica.html i els del seu racó, raco.js). Sense servidor propi:
// ntfy.sh guarda la subscripció i envia cada avís al servei de notificacions del mòbil (Google, Apple, Mozilla).
// La memòria cau 'avisos' (clau 'config') desa {servidor, temes, quan}; sw.js la fa servir per renovar la subscripció.
(function () {
  'use strict';
  if (window.AvisosWeb) { return; }
  var NTFY = 'https://ntfy.sh';
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var dins = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  var pot = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  function clau(txt) {
    var b = atob(txt.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((txt.length + 3) % 4));
    var u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) { u[i] = b.charCodeAt(i); }
    return u;
  }
  // Clau pública VAPID de ntfy.sh: es llegeix del servidor, així si la canvien seguim funcionant
  function clauServidor() {
    return fetch(NTFY + '/v1/config').then(function (r) { if (!r.ok) { throw 0; } return r.json(); })
      .then(function (c) { if (!c.web_push_public_key) { throw 0; } return c.web_push_public_key; })
      .catch(function () {
        return fetch(NTFY + '/config.js').then(function (r) { return r.text(); }).then(function (t) {
          var m = /"web_push_public_key"\s*:\s*"([^"]+)"/.exec(t);
          if (!m) { throw new Error('sense clau'); }
          return m[1];
        });
      });
  }
  function registra(sub, temes, metode) {
    var j = sub.toJSON();
    // text/plain: així el navegador no fa la consulta prèvia CORS; ntfy llegeix el JSON igualment
    return fetch(NTFY + '/v1/webpush', { method: metode || 'POST', headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: temes }) })
      .then(function (r) { if (!r.ok) { throw new Error('ntfy ' + r.status); } });
  }
  function config() {
    return caches.open('avisos').then(function (c) { return c.match('config'); })
      .then(function (r) { return r ? r.json() : null; })
      .then(function (cfg) { if (cfg && !cfg.temes) { cfg.temes = cfg.tema ? [cfg.tema] : []; } return cfg; })
      .catch(function () { return null; });
  }
  function desa(temes) {
    return caches.open('avisos').then(function (c) {
      return temes.length ? c.put('config', new Response(JSON.stringify({ servidor: NTFY, temes: temes, tema: temes[0], quan: Date.now() })))
        : c.delete('config');
    }).catch(function () {});
  }
  function reg() { return navigator.serviceWorker.ready; }

  // {pot, ios, dins, on (subscripció viva i permís), temes (els desats), quan}
  function estat() {
    if (!pot) { return Promise.resolve({ pot: false, ios: ios, dins: dins, on: false, temes: [] }); }
    return Promise.all([reg().then(function (r) { return r.pushManager.getSubscription(); }), config()]).then(function (x) {
      var on = !!x[0] && Notification.permission === 'granted';
      return { pot: true, ios: ios, dins: dins, on: on, permis: Notification.permission, temes: x[1] ? x[1].temes : [], quan: x[1] ? x[1].quan : 0 };
    });
  }

  // Deixa la subscripció d'aquest aparell exactament amb aquests temes (demana permís si cal).
  // Sense temes: es dóna de baixa del tot. Errors: 'bloc' (permís denegat), 'no' (no s'ha donat), altres (xarxa).
  function posa(temes) {
    temes = temes.filter(function (t, i) { return t && temes.indexOf(t) === i; });
    if (!pot) { return Promise.reject(new Error('no')); }
    var r0;
    return reg().then(function (r) { r0 = r; return r.pushManager.getSubscription(); }).then(function (sub) {
      if (!temes.length) {
        if (!sub) { return desa([]); }
        return registra(sub, [], 'DELETE').catch(function () {}).then(function () { return sub.unsubscribe(); }).then(function () { return desa([]); });
      }
      var perm = Notification.permission === 'granted' ? Promise.resolve('granted') : (permisDemanat || Notification.requestPermission());
      permisDemanat = null;
      return perm.then(function (p) {
        if (p !== 'granted') { throw new Error(p === 'denied' ? 'bloc' : 'no'); }
        return sub || clauServidor().then(function (k) { return r0.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clau(k) }); });
      }).then(function (s) { return registra(s, temes).then(function () { return desa(temes); }); });
    });
  }

  // Afegeix o treu uns temes i en substitueix d'altres: canvia(afegir, treure(t) → bool)
  // Safari (iPhone) només mostra la petició de permís si es fa dins del mateix toc: abans de llegir l'estat
  // (que és asíncron) ja es demana, i posa() aprofita aquesta mateixa resposta
  var permisDemanat = null;
  function canvia(afegir, treure) {
    if (pot && afegir && afegir.length && Notification.permission === 'default' && !permisDemanat) {
      try { permisDemanat = Promise.resolve(Notification.requestPermission()); } catch (e) { permisDemanat = null; }
    }
    return estat().then(function (e) {
      var nous = e.temes.filter(function (t) { return !treure || !treure(t); }).concat(afegir || []);
      return posa(nous).then(function () { return nous; });
    });
  }

  // Renovació silenciosa setmanal (ntfy esborra les subscripcions que no es renoven en 60 dies)
  function renova() {
    return estat().then(function (e) {
      // (de pas, treu un tema de prova que hagi quedat si es va tancar la pàgina a mitja prova)
      var bons = e.temes.filter(function (t) { return !esTemaProva(t); });
      if (e.on && e.temes.length && (bons.length < e.temes.length || Date.now() - (e.quan || 0) > 7 * 864e5)) { return posa(bons); }
    }).catch(function () {});
  }

  // ---- Avisos del racó: un tema de ntfy per zona i idioma (neu-en-xifres-z<i>-<idioma>), el mateix ordre que
  // ZONES_RACO de scripts/avisos.py i ZONES_AV de raco.js. Un cim, estació, refugi o punt rep els de la seva zona.
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  if (['ca', 'es', 'en'].indexOf(LANG) < 0) { LANG = 'ca'; }
  var ZONES = ['Tota l\'àrea', 'Aran - Franja Nord de la Pallaresa', 'Ribagorçana - Vall Fosca', 'Pallaresa', 'Perafita - Puigpedrós',
    'Vessant Nord del Cadí - Moixeró', 'Ter - Freser', 'Prepirineu'];
  var FRASE = {
    ca: ['tot el Pirineu', 'l\'Aran', 'la Ribagorçana', 'la Pallaresa', 'Perafita-Puigpedrós', 'el Cadí-Moixeró', 'el Ter-Freser', 'el Prepirineu'],
    es: ['todo el Pirineo', 'el Arán', 'la Ribagorçana', 'la Pallaresa', 'Perafita-Puigpedrós', 'el Cadí-Moixeró', 'el Ter-Freser', 'el Prepirineo'],
    en: ['the whole Pyrenees', 'Aran', 'Ribagorçana', 'Pallaresa', 'Perafita-Puigpedrós', 'Cadí-Moixeró', 'Ter-Freser', 'the Pre-Pyrenees']
  }[LANG];
  function esTemaRaco(t) { return /^neu-en-xifres-z\d-(ca|es|en)$/.test(t); }
  // El racó desat (localStorage 'raco', raco.js) amb el seu tema: {nom, zona, frase, tema}, o null si no n'hi ha
  function raco() {
    var r = null;
    try { r = JSON.parse(localStorage.getItem('raco')); } catch (e) { r = null; }
    if (!r || !r.t || !r.nom) { return Promise.resolve(null); }
    var k = r.tipus === 'cim' ? 'cims' : r.tipus === 'estacio' ? 'estacions' : null;
    var zP = r.t === 'zona' ? Promise.resolve(r.id) : r.zona ? Promise.resolve(r.zona)
      : !k || !r.id ? Promise.resolve(null)
      : fetch('dades/llocs.json').then(function (x) { return x.json(); }).then(function (ll) { return (ll[k] && ll[k][r.id] && ll[k][r.id].zona) || null; }).catch(function () { return null; });
    return zP.then(function (z) {
      var i = ZONES.indexOf(z);
      return { nom: r.t === 'zona' && i === 0 ? FRASE[0] : r.nom, zona: z, frase: i < 0 ? null : FRASE[i], tema: i < 0 ? null : 'neu-en-xifres-z' + i + '-' + LANG };
    });
  }

  // ---- Avís de prova de cap a cap: l'aparell s'afegeix un tema de prova propi i aleatori, el web hi publica un
  // missatge a ntfy.sh i el service worker (sw.js) avisa la pàgina quan l'ha rebut i mostrat. Després es treu el tema.
  // Errors: 'xarxa' (ntfy no respon), 'temps' (no ha arribat en 45 s), els de posa().
  function prova(titol, text) {
    var a = new Uint8Array(8);
    (window.crypto || window.msCrypto).getRandomValues(a);
    var id = Array.prototype.map.call(a, function (x) { return (x % 36).toString(36); }).join('');
    var tema = 'neu-en-xifres-prova-' + id;
    var url = new URL('cronica.html?avis=prova-' + id + '#avisos', document.baseURI).href;
    function treu() { return canvia([], function (t) { return t === tema; }).catch(function () {}); }
    return canvia([tema]).then(function () {
      return new Promise(function (ok, ko) {
        var sw = navigator.serviceWorker, rellotge;
        function rep(ev) { if (ev.data && ev.data.tipus === 'avis-prova' && ev.data.url === url) { neteja(); ok(); } }
        function neteja() { clearTimeout(rellotge); sw.removeEventListener('message', rep); }
        sw.addEventListener('message', rep);
        if (sw.startMessages) { sw.startMessages(); }
        rellotge = setTimeout(function () { neteja(); ko(new Error('temps')); }, 45000);
        fetch(NTFY + '/', { method: 'POST', headers: { 'Content-Type': 'text/plain' },
          body: JSON.stringify({ topic: tema, title: titol, message: text, click: url, tags: ['white_check_mark'] }) })
          .then(function (r) { if (!r.ok) { throw new Error(); } })
          .catch(function () { neteja(); ko(new Error('xarxa')); });
      });
    }).then(function () { return treu(); }, function (e) { return treu().then(function () { throw e; }); });
  }
  function esTemaProva(t) { return /^neu-en-xifres-prova-/.test(t); }

  // Versió d'iOS (els avisos web hi funcionen des de la 16.4, i només amb l'app instal·lada)
  var iosV = (function () { var m = /OS (\d+)_(\d+)/.exec(ua); return m ? Number(m[1]) + Number(m[2]) / 100 : null; })();
  var android = /Android/.test(ua);

  window.AvisosWeb = { pot: pot, ios: ios, iosV: iosV, android: android, dins: dins, estat: estat, posa: posa, canvia: canvia, renova: renova,
    raco: raco, esTemaRaco: esTemaRaco, prova: prova, esTemaProva: esTemaProva };
})();
