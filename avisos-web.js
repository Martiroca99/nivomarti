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
      return { pot: true, ios: ios, dins: dins, on: on, temes: x[1] ? x[1].temes : [], quan: x[1] ? x[1].quan : 0 };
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
      if (e.on && e.temes.length && Date.now() - (e.quan || 0) > 7 * 864e5) { return posa(e.temes); }
    }).catch(function () {});
  }

  window.AvisosWeb = { pot: pot, ios: ios, dins: dins, estat: estat, posa: posa, canvia: canvia, renova: renova };
})();
