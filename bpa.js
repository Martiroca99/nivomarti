// Butlletí de Perill d'Allaus (BPA) de l'ICGC: l'única lectura del grau i de la vigència per a tot el web.
// La fan servir la portada (resposta.js, observacio.js), A la muntanya (muntanya.js, muntanya-seccions.js, assistent.js,
// ruta.js), les rutes (llocs.js), el panell i el full de sortida. La versió en Python és a scripts/avisos.py (bpa_grau,
// bpa_vigent); .github/scripts/prova_bpa.py comprova que totes dues diuen el mateix amb butlletins reals.
//
// - Grau: l'API en dona dos (grau_perill_primari i grau_perill_secundari) quan el perill canvia dins de la zona o del
//   període: per altitud («2 per sota de 2.400 m, 3 per sobre»), per hora («3 a partir de migdia») o per dia («3 per a
//   dilluns»). El primari NO és sempre el més alt: a la temporada 2025-26 el secundari el superava en un de cada sis
//   graus publicats. Quan n'hi ha dos es mostra sempre el més alt, amb la frase oficial (perill_text) al costat.
// - Vigència: per a un dia sense butlletí nou, l'API torna l'últim que hi ha. Passat datavalidesabutlleti no es mostra cap grau.
(function () {
  'use strict';
  if (window.Bpa) { return; }
  var T = {
    ca: { loc: 'ca-ES', emes: 'Butlletí de l\'ICGC emès {0}', fins: ', vàlid fins {1}', cad: 'L\'últim butlletí va caducar {0}. Consulta bpa.icgc.cat.', ofi: '',
      varia: 'On el grau canvia amb l\'altitud, l\'hora o el dia, es mostra el més alt.' },
    es: { loc: 'es-ES', emes: 'Boletín del ICGC emitido el {0}', fins: ', válido hasta el {1}', cad: 'El último boletín caducó el {0}. Consulta bpa.icgc.cat.', ofi: 'Texto oficial: ',
      varia: 'Donde el grado cambia con la altitud, la hora o el día, se muestra el más alto.' },
    en: { loc: 'en-GB', emes: 'ICGC bulletin issued on {0}', fins: ', valid until {1}', cad: 'The latest bulletin expired on {0}. Check bpa.icgc.cat.', ofi: 'Official text (in Catalan): ',
      varia: 'Where the level changes with elevation, time or day, the highest one is shown.' }
  };
  // L'idioma es mira cada cop: el panell i el full de sortida el posen després de carregar aquest fitxer
  function t() { return T[(document.documentElement.lang || 'ca').slice(0, 2)] || T.ca; }

  function num(v) { var n = Number(v); return n >= 1 && n <= 5 ? Math.floor(n) : 0; }
  function dia(v) { var m = /^\d{4}-\d{2}-\d{2}/.exec(String(v || '')); return m ? m[0] : ''; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  function avui() { return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }); }
  // El grau que es mostra d'una zona: el més alt dels dos (0 = sense grau)
  function grau(z) { return z ? Math.max(num(z.grau_perill_primari), num(z.grau_perill_secundari)) : 0; }
  function partit(z) { var a = z ? num(z.grau_perill_primari) : 0, b = z ? num(z.grau_perill_secundari) : 0; return !!(a && b && a !== b); }
  // Sense data de validesa només es dona per bo el dia que surt
  function vigent(z, d) {
    if (!z) { return false; }
    d = d || avui();
    var fins = dia(z.datavalidesabutlleti) || dia(z.databutlleti);
    return !!fins && fins >= d;
  }
  // Les zones amb butlletí vigent el dia d. Si no n'hi ha cap: Error 'buit' (l'API no torna res) o 'caducat' (amb .fins)
  function vigents(llista, d) {
    if (!llista || !llista.length) { throw new Error('buit'); }
    var r = llista.filter(function (z) { return vigent(z, d); });
    if (!r.length) {
      var e = new Error('caducat');
      e.fins = llista.map(function (z) { return dia(z.datavalidesabutlleti) || dia(z.databutlleti); }).sort().pop();
      throw e;
    }
    return r;
  }
  // Text per a la pantalla quan el butlletí ha caducat ('' si l'error és un altre)
  function motiu(e) {
    if (!e || e.message !== 'caducat' || !e.fins) { return ''; }
    return t().cad.replace('{0}', data(e.fins));
  }
  // «24 de desembre»; en català amb l'article («el 24 de desembre», «l'1 de gener», «al 25»), que en castellà i anglès ja és a la frase
  function data(d, curt, al) {
    var L = t(), n = Number(d.slice(8)), s = curt ? String(n) : new Date(d + 'T12:00:00Z').toLocaleDateString(L.loc, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    return L === T.ca ? (n === 1 || n === 11 ? (al ? 'a l\'' : 'l\'') : al ? 'al ' : 'el ') + s : s;
  }
  // De quin butlletí surt el grau: «Butlletí de l'ICGC emès el 24 de desembre, vàlid fins al 25». Accepta una zona o una llista;
  // si no són del mateix butlletí, una frase per a cada un. '' si l'API no en dona la data
  function emissio(z) {
    var L = t(), fet = {};
    return [].concat(z || []).map(function (x) {
      var e = dia(x && x.databutlleti), f = dia(x && x.datavalidesabutlleti);
      if (!e) { return ''; }
      return L.emes.replace('{0}', data(e)) + (f && f !== e ? L.fins.replace('{1}', data(f, L !== T.en && f.slice(0, 7) === e.slice(0, 7), true)) : '') + '.';
    }).filter(function (s) { var nou = s && !fet[s]; fet[s] = 1; return nou; }).join(' ');
  }
  // Text oficial en HTML segur, amb la xifra i la unitat sempre a la mateixa línia («1.100 m»)
  function text(s) { return esc(String(s).replace(/(\d) (?=(?:%|km²|km\/h|km|m|cm|mm|hm³|h|°C)(?![\wà-ú²³]))/g, '$1\u00a0')); }
  // La frase oficial del grau (HTML segur), només quan n'hi ha dos
  function frase(z) {
    var ofi = z && String(z.perill_text || '').replace(/\s+/g, ' ').trim();
    return partit(z) && ofi ? '<span class="bpa-ofi" translate="no">' + t().ofi + '<span lang="ca">' + text(ofi) + '</span></span>' : '';
  }
  // Compartim la consulta entre els blocs d'una pàgina. No es desa cap resposta al disc.
  var consulta, inici, dataConsulta;
  function demana(d) {
    if (consulta && dataConsulta === d && Date.now() - inici < 1000) { return consulta; }
    dataConsulta = d; inici = Date.now();
    var c = window.AbortController ? new AbortController() : null;
    var limit = c && setTimeout(function () { c.abort(); }, 20000);
    var url = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=' + d + ';1';
    var p = consulta = fetch(url, { cache: 'no-store', signal: c ? c.signal : undefined })
      .then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); })
      .then(function (b) { return vigents(b, d); });
    p.then(function () { clearTimeout(limit); }, function () { clearTimeout(limit); if (consulta === p) { consulta = null; } });
    return p;
  }
  // Un grau antic no es pot conservar mentre es comprova el nou. En reprendre una pestanya
  // o canviar de dia, buida() retira també les còpies que servirien per repintar una altra zona.
  // La promesa retornada correspon al primer dibuix (panell imprimible).
  function segueix(rep, buida) {
    var seq = 0, darrerDia, iniciBloc, alarma;
    function programa() {
      clearTimeout(alarma);
      var h = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Madrid', hour12: false }).split(':');
      var finsMitjanit = 86400 - (Number(h[0]) * 3600 + Number(h[1]) * 60 + Number(h[2]));
      alarma = setTimeout(function () { if (!document.hidden) { actualitza(); } }, Math.min(900, finsMitjanit) * 1000);
    }
    function actualitza() {
      var id = ++seq, d = darrerDia = avui();
      iniciBloc = Date.now();
      programa();
      if (id > 1) { buida(); }
      return demana(d).then(function (b) {
        if (id !== seq) { return; }
        if (avui() !== d) { return actualitza(); }
        return rep(b);
      }).catch(function (e) { if (id === seq) { buida(e); } });
    }
    function torna(e) {
      if (document.hidden || (e.type === 'pageshow' && !e.persisted)) { return; }
      if (avui() !== darrerDia || e.type === 'online' || Date.now() - iniciBloc >= 1000) { actualitza(); }
    }
    document.addEventListener('visibilitychange', torna);
    window.addEventListener('pageshow', torna);
    window.addEventListener('online', torna);
    return actualitza();
  }
  window.Bpa = { avui: avui, grau: grau, partit: partit, vigent: vigent, vigents: vigents, segueix: segueix, motiu: motiu, emissio: emissio, frase: frase, text: text, varia: function () { return t().varia; } };
})();
