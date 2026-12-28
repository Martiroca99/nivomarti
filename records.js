// Rècords en directe a «Avui al Pirineu» (portada). Només es carrega quan dades/records.json té algun rècord de la
// mateixa imatge que la portada (resposta.js); si no n'hi ha, no es baixa ni es veu res.
// Les frases ja vénen escrites en ca/es/en per xarxes/records.py; aquí només s'hi afegeix:
//   · una insígnia animada (🏆 rècord de molta neu o de neu primerenca; 📉 rècord de poca neu o de neu tardana)
//   · una barra que compara el valor d'ara amb el rècord anterior (camp «compara» de records.py): una ratlla marca el
//     rècord anterior i la barra d'ara hi creix fins a passar-la (o quedar-se'n curta, si és un mínim).
// Les xifres són exactament les de records.json (les mateixes de la crònica, la story i premsa.html).
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { alt: 'Rècord', baix: 'Rècord de poca neu', curtMax: 'Màxim de {0} temporades', curtMin: 'Mínim de {0} temporades', abansMaxCurt: 'Màxim anterior', ara: 'Última imatge', abansMax: 'Rècord anterior', abansMin: 'Mínim anterior',
      desMax: 'Últim cop amb més neu', desMin: 'Últim cop amb menys neu', loc: 'ca-ES',
      aria: '{0}: {1}. {2} ({3}): {4}.' },
    es: { alt: 'Récord', baix: 'Récord de poca nieve', curtMax: 'Máximo de {0} temporadas', curtMin: 'Mínimo de {0} temporadas', abansMaxCurt: 'Máximo anterior', ara: 'Última imagen', abansMax: 'Récord anterior', abansMin: 'Mínimo anterior',
      desMax: 'Última vez con más nieve', desMin: 'Última vez con menos nieve', loc: 'es-ES',
      aria: '{0}: {1}. {2} ({3}): {4}.' },
    en: { alt: 'Record', baix: 'Low-snow record', curtMax: 'Highest in {0} seasons', curtMin: 'Lowest in {0} seasons', abansMaxCurt: 'Previous high', ara: 'Latest image', abansMax: 'Previous record', abansMin: 'Previous low',
      desMax: 'Last time with more snow', desMin: 'Last time with less snow', loc: 'en-GB',
      aria: '{0}: {1}. {2} ({3}): {4}.' }
  };
  var L = T[LANG] || T.ca;
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function f(s) { var a = arguments; return s.replace(/\{(\d)\}/g, function (x, i) { return a[+i + 1]; }); }
  function alt(id) { return /max|aviat/.test(id); }
  function num(v, u) {
    var d = u === '%' ? 1 : 0;
    return Number(v).toLocaleString(L.loc, { minimumFractionDigits: d, maximumFractionDigits: d }) + (u === '%' ? ' %' : ' ' + u);
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }

  // Barra: tot va de 0 al valor més gran (+12 % de marge), perquè la llargada sigui proporcional a la xifra
  // dia: la data de la imatge, en lloc d'«Última imatge», quan alguna zona en té una de més nova (actual.est)
  function barra(c, id, curt, dia) {
    var dalt = alt(id), max = Math.max(c.ara, c.abans) * 1.12 || 1;
    var quan = c.abans_temp || c.abans_any;
    var etAbans = c.tipus === 'des' ? (dalt ? L.desMax : L.desMin) : (dalt ? (curt ? L.abansMaxCurt : L.abansMax) : L.abansMin);
    var b = el('span', 'rv-barra');
    b.setAttribute('role', 'img');
    b.setAttribute('aria-label', f(L.aria, dia || L.ara, num(c.ara, c.unitat), etAbans, quan, num(c.abans, c.unitat)));
    var pista = el('span', 'rv-pista');
    var ple = el('span', 'rv-ple' + (dalt ? '' : ' rv-baix'));
    var tic = el('span', 'rv-tic');
    tic.style.left = (100 * c.abans / max) + '%';
    pista.appendChild(ple); pista.appendChild(tic);
    var et = el('span', 'rv-et');
    var a = el('span', 'rv-et-ara'); a.appendChild(el('i', '', (dia || L.ara) + ' ')); a.appendChild(el('b', '', num(c.ara, c.unitat)));
    var r = el('span', 'rv-et-abans'); r.appendChild(el('i', '', etAbans + ' · ' + quan + ' ')); r.appendChild(el('b', '', num(c.abans, c.unitat)));
    et.appendChild(a); et.appendChild(r);
    b.appendChild(pista); b.appendChild(et);
    b._fi = 100 * c.ara / max;
    b._tic = 100 * c.abans / max;
    return b;
  }

  // Animació: la barra creix (1,4 s) i, quan passa la ratlla del rècord anterior, la insígnia «salta»
  function anima(linia, ins, b) {
    var ple = b && b.querySelector('.rv-ple');
    function final() { if (ple) { ple.style.width = b._fi + '%'; } ins.classList.add('rv-batut'); linia.classList.add('rv-fet'); }
    if (reduit || !('IntersectionObserver' in window) || !window.requestAnimationFrame) { final(); return; }
    var io = new IntersectionObserver(function (e) {
      if (!e.some(function (x) { return x.isIntersecting; })) { return; }
      io.disconnect();
      linia.classList.add('rv-entra');
      if (!ple) { setTimeout(final, 550); return; }
      var t0 = null, dur = 1400, salta = false;
      function pas(t) {
        if (!t0) { t0 = t; }
        var k = Math.min((t - t0) / dur, 1), w = b._fi * (1 - Math.pow(1 - k, 3));
        ple.style.width = w + '%';
        // en un màxim, la insígnia salta quan la barra passa el rècord; en un mínim, quan s'atura abans d'arribar-hi
        if (!salta && ((b._fi >= b._tic && w >= b._tic) || k === 1)) { salta = true; ins.classList.add('rv-batut'); }
        if (k < 1) { requestAnimationFrame(pas); } else { linia.classList.add('rv-fet'); }
      }
      setTimeout(function () { requestAnimationFrame(pas); }, 250);
    }, { threshold: 0.6 });
    io.observe(linia);
  }

  window.recordsViu = function (linia, v, dia) {
    if (!linia || !v || !v.length || linia.querySelector('.rv-ins')) { return; }
    var r0 = v[0], dalt = alt(r0.id);
    linia.classList.add('rv', dalt ? 'rv-alt' : 'rv-baix');
    var ic = linia.querySelector('.rd-ic');
    var ins = el('span', 'rv-ins');
    ins.appendChild(el('span', 'rv-copa', dalt ? '🏆' : '📉'));
    // Amb una sèrie curta (Sentinel-2, des del 2017) no en diem «rècord»: «mínim/màxim de N temporades»
    var curt = r0.temporades != null && r0.temporades < 20;
    ins.appendChild(el('span', 'rv-nom', curt ? f(dalt ? L.curtMax : L.curtMin, r0.temporades) : dalt ? L.alt : L.baix));
    ins.setAttribute('translate', 'no');
    if (ic) { ic.replaceWith(ins); } else { linia.insertBefore(ins, linia.firstChild); }
    var c = v.filter(function (x) { return x.compara && x.compara.ara != null && x.compara.abans != null; })[0];
    var b = null;
    if (c) {
      b = barra(c.compara, c.id, c.temporades != null && c.temporades < 20, dia);
      b.setAttribute('translate', 'no');
      linia.appendChild(b);
    }
    anima(linia, ins, b);
  };
})();
