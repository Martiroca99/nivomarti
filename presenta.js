// Mode presentació de la portada (botó «⛶ Presenta» de «Avui al Pirineu», o l'adreça index.html#presenta).
// Les xifres i els mapes d'avui a pantalla completa, diapositiva a diapositiva, per a una reunió o una pantalla gran.
// Només es baixa en tocar el botó (amb presenta.css): a la portada no pesa res.
//
// Una sola veritat: no es calcula cap xifra. Tot es copia del que la portada ja ha pintat (estat actual, «Avui al
// Pirineu», barra de l'habitual, «Abans i ara», rècords), de manera que la presentació diu sempre exactament el mateix
// que la pàgina, en el mateix idioma i per a la mateixa zona triada. Si un bloc no hi és (dada que ha fallat), la seva
// diapositiva no surt.
//
// Controls: fletxes, espai, Re Pàg/Av Pàg, Inici/Fi, F (pantalla completa), P (passi automàtic), Esc (surt);
// lliscar el dit al mòbil; botons a la pantalla. Passi automàtic: 10 s per diapositiva (pensat per a una TV).
(function () {
  'use strict';
  var LANG = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { titol: 'Mode presentació', avui: 'Avui al Pirineu català', neuA: 'La neu al Pirineu català', imatge: 'Imatge Sentinel-2', mapa: 'Mapa de neu', cota: 'Cota de neu',
      hab: 'Respecte a l\'habitual', munt: 'A la muntanya', abans: 'Abans i ara', record: 'Rècord', mes: 'Més dades, cada dia',
      neu: 'Neu', clapes: 'Clapes de neu', fora: 'Fora de l\'àmbit', foraZ: 'Fora de la zona',
      ant: 'Anterior', seg: 'Següent', auto: 'Passi automàtic (P)', pausa: 'Atura el passi (P)', pc: 'Pantalla completa (F)', tanca: 'Surt (Esc)',
      dia: 'Diapositiva {0} de {1}', ves: 'Ves a la diapositiva {0}', zona: 'Zona' },
    es: { titol: 'Modo presentación', avui: 'Hoy en el Pirineo catalán', neuA: 'La nieve en el Pirineo catalán', imatge: 'Imagen Sentinel-2', mapa: 'Mapa de nieve', cota: 'Cota de nieve',
      hab: 'Respecto a lo normal', munt: 'En la montaña', abans: 'Antes y ahora', record: 'Récord', mes: 'Más datos, cada día',
      neu: 'Nieve', clapes: 'Manchas de nieve', fora: 'Fuera del ámbito', foraZ: 'Fuera de la zona',
      ant: 'Anterior', seg: 'Siguiente', auto: 'Pase automático (P)', pausa: 'Detén el pase (P)', pc: 'Pantalla completa (F)', tanca: 'Salir (Esc)',
      dia: 'Diapositiva {0} de {1}', ves: 'Ir a la diapositiva {0}', zona: 'Zona' },
    en: { titol: 'Presentation mode', avui: 'Today in the Catalan Pyrenees', neuA: 'Snow in the Catalan Pyrenees', imatge: 'Sentinel-2 image', mapa: 'Snow map', cota: 'Snow line',
      hab: 'Compared with normal', munt: 'In the mountains', abans: 'Then and now', record: 'Record', mes: 'More data, every day',
      neu: 'Snow', clapes: 'Patchy snow', fora: 'Outside the study area', foraZ: 'Outside the zone',
      ant: 'Previous', seg: 'Next', auto: 'Autoplay (P)', pausa: 'Stop autoplay (P)', pc: 'Full screen (F)', tanca: 'Exit (Esc)',
      dia: 'Slide {0} of {1}', ves: 'Go to slide {0}', zona: 'Zone' }
  };
  var L = T[LANG] || T.ca;
  var ZONA_TOTA = 'Tota l\'àrea';
  var PASSI = 10000;
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };
  function f(s) { var a = arguments; return s.replace(/\{(\d)\}/g, function (x, i) { return a[+i + 1]; }); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }
  function txt(id) { var e = $(id); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function ple(id) { var t = txt(id); return t && t !== '–' ? t : ''; }
  function etiqueta(id) { var e = $(id), p = e && e.parentNode.querySelector('.etiqueta'); return p ? p.textContent.trim() : ''; }
  // Còpia d'un tros de la portada sense ids (no es poden repetir) ni el que estigui amagat
  function copia(node) {
    var c = node.cloneNode(true);
    c.removeAttribute('id');
    [].forEach.call(c.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
    [].forEach.call(c.querySelectorAll('[hidden]'), function (x) { x.remove(); });
    return c;
  }
  function visible(id) { var e = $(id); return !!(e && !e.hidden && !(e.closest && e.closest('[hidden]'))); }

  // ------------------------------------------------------------------ diapositives
  function nomZona() {
    var s = $('sel-zona');
    if (!s || !s.value || s.value === ZONA_TOTA) { return ''; }
    return s.options[s.selectedIndex].textContent.trim();
  }
  function cap(dia, kicker, titol) {
    var h = el('div', 'pr-cap');
    h.appendChild(el('p', 'pr-kicker', kicker));
    if (titol) { h.appendChild(el('h2', 'pr-titol', titol)); }
    dia.appendChild(h);
  }
  function nova(cls, nom) { var d = el('section', 'pr-dia ' + cls); d.setAttribute('aria-roledescription', 'slide'); d.setAttribute('aria-label', nom); return d; }

  function diaPortada(act) {
    var sup = ple('e-sup');
    if (!sup) { return null; }
    // «Avui» només si la imatge és d'avui (comu.js quanImatge, la mateixa regla a tot el web)
    var q0 = act && act.data && window.quanImatge ? window.quanImatge(act.data) : null, tit = q0 && q0.avui ? L.avui : L.neuA;
    var d = nova('pr-portada', tit), z = nomZona();
    cap(d, tit + (z ? ' · ' + z : ''), null);
    var cos = el('div', 'pr-cos');
    cos.appendChild(el('p', 'pr-et', etiqueta('e-sup')));
    cos.appendChild(el('p', 'pr-gran', sup));
    if (ple('e-pct')) { cos.appendChild(el('p', 'pr-sub', ple('e-pct'))); }
    var q = el('p', 'pr-quan');
    q.appendChild(el('span', 'pr-quan-et', L.imatge + ' · '));
    q.appendChild(el('b', '', ple('e-data')));
    cos.appendChild(q);
    if (ple('e-est')) { cos.appendChild(el('p', 'pr-conf', ple('e-est'))); }   // zones amb una imatge més nova que la del total
    if (visible('e-vis') && $('e-vis').textContent.trim()) { var v = copia($('e-vis')); v.className = 'pr-conf'; cos.appendChild(v); }
    d.appendChild(cos);
    var m = document.querySelector('header svg.muntanyes');
    if (m) { var mc = m.cloneNode(true); mc.setAttribute('class', 'pr-muntanyes'); mc.setAttribute('aria-hidden', 'true'); d.appendChild(mc); }
    return d;
  }

  function diaMapa(act) {
    var m = act && act.mapa;
    if (!m || !m.fitxer) { return null; }
    var zona = $('sel-zona') ? $('sel-zona').value : ZONA_TOTA, teZona = !!(m.zones || {})[zona];
    if (act.est && act.est.zones[zona]) { return null; }   // la xifra és d'una imatge més nova, de la qual no hi ha foto de la zona
    var url = (teZona ? m.zones[zona] : m.fitxer) + '?v=' + encodeURIComponent(m.v || m.data);
    // La foto és sempre la de l'última imatge sencera; el peu del mapa de la portada, si l'est en té una de més nova, parla de dues
    var quan = act.est ? ple('e-data-et') + ' · ' + ple('e-data') : ple('mapa-data') || ple('e-data') || m.data;
    var d = nova('pr-mapa', L.mapa);
    var fig = el('figure', 'pr-mapa-fig');
    var img = el('img');
    img.alt = L.mapa + ' · ' + quan;
    img.decoding = 'async';
    img.setAttribute('data-src', url);
    fig.appendChild(img);
    var peu = el('figcaption', 'pr-mapa-peu');
    peu.appendChild(el('b', '', L.mapa + ' · ' + quan));
    var ll = el('span', 'pr-llegenda');
    [['m-neu', L.neu], ['m-clapes', L.clapes], ['m-fora', teZona ? L.foraZ : L.fora]].forEach(function (x) {
      var s = el('span'); s.appendChild(el('i', x[0])); s.appendChild(document.createTextNode(x[1])); ll.appendChild(s);
    });
    peu.appendChild(ll);
    fig.appendChild(peu);
    d.appendChild(fig);
    return d;
  }

  function diaCota() {
    var c = ple('e-cota');
    if (!c) { return null; }
    var d = nova('pr-cota', L.cota);
    cap(d, etiqueta('e-cota') || L.cota, null);
    var cos = el('div', 'pr-cos');
    cos.appendChild(el('p', 'pr-gran', c));
    if (ple('e-r2')) { cos.appendChild(el('p', 'pr-sub', ple('e-r2'))); }
    if (visible('e-orient') && $('e-orient').children.length) {
      cos.appendChild(el('p', 'pr-et pr-et-or', etiqueta('e-orient')));
      var o = copia($('e-orient')); o.className = 'orients pr-orients';
      cos.appendChild(o);
      if (ple('e-orient-nota')) { cos.appendChild(el('p', 'pr-nota', ple('e-orient-nota'))); }
    }
    d.appendChild(cos);
    return d;
  }

  function diaHabitual() {
    if (!visible('avanc-mesura')) { return null; }
    var a = $('avanc-clima');
    var d = nova('pr-hab ' + (a.classList.contains('deficit') ? 'deficit' : a.classList.contains('superavit') ? 'superavit' : ''), L.hab);
    cap(d, L.hab + (nomZona() ? ' · ' + nomZona() : ''), null);
    var cos = el('div', 'pr-cos');
    cos.appendChild(el('h2', 'pr-titol', txt('avanc-t')));
    var mes = copia($('avanc-mesura')); mes.removeAttribute('aria-hidden'); mes.setAttribute('aria-hidden', 'true');
    mes.classList.remove('omple'); mes.classList.add('pr-mesura');   // «omple» (comu.js) la deixaria buida fins que es veu a la pàgina
    cos.appendChild(mes);
    // l'enllaç a Clima i tendències no té sentit aquí: es treu l'última frase si és la invitació
    var s = txt('avanc-s').replace(/\.\s*(Mira|Mira cómo|See how|Look at)[^.]*$/i, '.');
    cos.appendChild(el('p', 'pr-sub', s));
    if (ple('avanc-r')) { cos.appendChild(el('p', 'pr-nota', ple('avanc-r'))); }
    d.appendChild(cos);
    return d;
  }

  function diaMuntanya() {
    var ids = ['rd-allaus', 'rd-previsio', 'rd-desde'].filter(visible);
    if (!ids.length) { return null; }
    var d = nova('pr-munt', L.munt);
    cap(d, L.munt, null);
    var g = el('div', 'pr-targetes n' + ids.length);
    ids.forEach(function (id) {
      var t = $(id), k = el('div', 'pr-targeta');
      var et = t.querySelector('.rd-et');
      k.appendChild(el('span', 'pr-t-ic', et.getAttribute('data-ic') || ''));
      k.appendChild(el('span', 'pr-t-et', et.textContent.trim()));
      var v = copia(t.querySelector('.rd-v')); v.className = 'pr-t-v'; k.appendChild(v);
      var s = copia(t.querySelector('.rd-s')); s.className = 'pr-t-s'; k.appendChild(s);
      g.appendChild(k);
    });
    d.appendChild(g);
    return d;
  }

  function src(img) { return img ? (img.getAttribute('src') || img.getAttribute('data-src') || '') : ''; }
  function diaAbansAra() {
    if (!visible('comp-bloc')) { return null; }
    var ia = $('comp-img-abans'), ib = $('comp-img-ara'), sa = src(ia), sb = src(ib);
    if (!sa || !sb) { return null; }
    var d = nova('pr-abans', L.abans);
    cap(d, L.abans, null);
    var c = el('div', 'pr-comp');
    var r = getComputedStyle($('comparador-neu')).getPropertyValue('--ratio');
    if (r && r.trim()) { c.style.setProperty('--ratio', r.trim()); }
    [[ia, sa, 'pr-c-abans'], [ib, sb, 'pr-c-ara']].forEach(function (x) {
      var i = el('img', x[2]); i.alt = x[0].alt; i.setAttribute('data-src', x[1]); i.decoding = 'async';
      if (x[0].style.background) { i.style.background = x[0].style.background; }
      c.appendChild(i);
    });
    c.appendChild(el('span', 'pr-c-linia'));
    c.appendChild(el('span', 'pr-c-rot esq', ple('comp-et-abans')));
    c.appendChild(el('span', 'pr-c-rot dre', ple('comp-et-ara')));
    d.appendChild(c);
    return d;
  }

  function diaRecord() {
    if (!visible('rd-record')) { return null; }
    var d = nova('pr-rec', L.record);
    var r = copia($('rd-record'));
    r.className = 'pr-rec-linia ' + ($('rd-record').classList.contains('rv-baix') ? 'rv-baix' : 'rv-alt');
    [].forEach.call(r.querySelectorAll('.rv-batut'), function (x) { x.classList.remove('rv-batut'); });
    var p = r.querySelector('.rv-ple');
    // La barra de la pàgina no s'omple fins que es veu (records.js): el valor final és a _fi
    if (p) { var bo = $('rd-record').querySelector('.rv-barra'); r._fi = bo && bo._fi != null ? bo._fi + '%' : p.style.width; p.style.width = '0'; }
    d.appendChild(r);
    d._entra = function () {
      var ins = r.querySelector('.rv-ins');
      r.classList.remove('rv-entra'); void r.offsetWidth; r.classList.add('rv-entra');
      if (p) { p.style.width = '0'; void p.offsetWidth; p.style.width = r._fi; }
      if (ins) { ins.classList.remove('rv-batut'); setTimeout(function () { ins.classList.add('rv-batut'); }, reduit ? 0 : 1300); }
    };
    return d;
  }

  function diaFinal() {
    var d = nova('pr-final', L.mes);
    var h = document.querySelector('header h1');
    var cos = el('div', 'pr-cos');
    cos.appendChild(el('p', 'pr-kicker', L.mes));
    cos.appendChild(el('h2', 'pr-marca', h ? h.textContent.trim() : ''));
    var u = (location.origin + location.pathname).replace(/index\.html$/, '');
    cos.appendChild(el('p', 'pr-url', u.replace(/^https?:\/\//, '')));
    var p = document.querySelector('.procedencia');
    if (p) { var pc = el('p', 'pr-nota'); pc.textContent = p.textContent.replace(/\s+/g, ' ').trim().replace(/ · (com citar-ho|cómo citarlo|how to cite)$/, ''); cos.appendChild(pc); }   // l'enllaç «com citar-ho» no és per a la pantalla
    d.appendChild(cos);
    var m = document.querySelector('header svg.muntanyes');
    if (m) { var mc = m.cloneNode(true); mc.setAttribute('class', 'pr-muntanyes'); mc.setAttribute('aria-hidden', 'true'); d.appendChild(mc); }
    return d;
  }

  // ------------------------------------------------------------------ visor
  var arrel = null, dies = [], ara = 0, passi = null, t0 = 0, focusAbans = null, amagaCursor = null, botons = {};
  // Al mòbil (i a l'app instal·lada) el botó o el gest «enrere» tanca la presentació en lloc de sortir de la pàgina
  var tactil = !!(window.matchMedia && window.matchMedia('(hover: none), (max-width: 700px)').matches && history.pushState), historial = false;
  function enrere() { if (arrel) { historial = false; tanca(); } }

  function ves(i, dir) {
    if (!dies.length) { return; }
    i = (i + dies.length) % dies.length;
    var vell = dies[ara], nou = dies[i];
    if (vell !== nou) {
      vell.classList.remove('pr-ara', 'pr-surt-e', 'pr-surt-d');
      vell.classList.add(dir < 0 ? 'pr-surt-d' : 'pr-surt-e');
      vell.setAttribute('aria-hidden', 'true');
    }
    nou.classList.remove('pr-surt-e', 'pr-surt-d', 'pr-ve-e', 'pr-ve-d');
    nou.classList.add(dir < 0 ? 'pr-ve-e' : 'pr-ve-d');
    void nou.offsetWidth;
    nou.classList.add('pr-ara');
    nou.removeAttribute('aria-hidden');
    ara = i;
    if (/pr-(portada|mapa|hab|final)\b/.test(nou.className)) { arrel.setAttribute('data-fosc', ''); } else { arrel.removeAttribute('data-fosc'); }
    // imatges: la d'ara i la següent (no es baixa res que no es vegi)
    [i, (i + 1) % dies.length].forEach(function (k) {
      [].forEach.call(dies[k].querySelectorAll('img[data-src]'), function (im) { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); });
    });
    if (nou._entra) { nou._entra(); }
    botons.compte.textContent = (i + 1) + ' / ' + dies.length;
    botons.compte.setAttribute('aria-label', f(L.dia, i + 1, dies.length));
    [].forEach.call(botons.punts.children, function (p, k) { p.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    t0 = Date.now();
    if (passi) { reiniciaBarra(); }
  }
  function reiniciaBarra() {
    var b = botons.temps;
    b.style.transition = 'none'; b.style.transform = 'scaleX(0)';
    void b.offsetWidth;
    if (passi) { b.style.transition = 'transform ' + (PASSI / 1000) + 's linear'; b.style.transform = 'scaleX(1)'; }
  }
  function commutaPassi(on) {
    on = on == null ? !passi : on;
    clearInterval(passi); passi = null;
    if (on) { passi = setInterval(function () { ves(ara + 1, 1); }, PASSI); }
    botons.passi.textContent = on ? '⏸' : '▶';
    botons.passi.title = botons.passi.ariaLabel = on ? L.pausa : L.auto;
    botons.passi.setAttribute('aria-label', on ? L.pausa : L.auto);
    botons.passi.setAttribute('aria-pressed', on ? 'true' : 'false');
    arrel.classList.toggle('pr-passi', on);
    reiniciaBarra();
  }
  function enPantallaCompleta() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function pantallaCompleta(on) {
    var d = document.documentElement;
    try {
      if (on && !enPantallaCompleta()) { var r = (d.requestFullscreen || d.webkitRequestFullscreen || function () {}).call(d); if (r && r.catch) { r.catch(function () {}); } }
      else if (!on && enPantallaCompleta()) { var s = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (s && s.catch) { s.catch(function () {}); } }
    } catch (e) { /* sense pantalla completa (iPhone): el visor ja ocupa tota la finestra */ }
  }
  function tecla(e) {
    if (!arrel || e.altKey || e.ctrlKey || e.metaKey) { return; }
    var k = e.key;
    if ((k === ' ' || k === 'Spacebar') && e.target && e.target.closest && e.target.closest('button, a[href]')) { return; }   // l'espai activa el botó que té el focus
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'Spacebar') { ves(ara + 1, 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { ves(ara - 1, -1); }
    else if (k === 'Home') { ves(0, -1); }
    else if (k === 'End') { ves(dies.length - 1, 1); }
    else if (k === 'Escape') { tanca(); }
    else if (k === 'f' || k === 'F') { pantallaCompleta(!enPantallaCompleta()); }
    else if (k === 'p' || k === 'P') { commutaPassi(); }
    else if (k === 'Tab') { atrapa(e); return; }
    else { return; }
    e.preventDefault();
    if (k !== 'p' && k !== 'P' && passi) { commutaPassi(true); }   // en moure's a mà, el passi torna a comptar des de zero
  }
  function atrapa(e) {
    var f = [].filter.call(arrel.querySelectorAll('button, a[href]'), function (x) { return x.offsetParent !== null; });
    if (!f.length) { return; }
    var p = f[0], u = f[f.length - 1];
    if (e.shiftKey && document.activeElement === p) { u.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === u) { p.focus(); e.preventDefault(); }
  }
  function moviment() {
    if (!arrel) { return; }
    arrel.classList.remove('pr-quiet');
    clearTimeout(amagaCursor);
    amagaCursor = setTimeout(function () { if (arrel) { arrel.classList.add('pr-quiet'); } }, 3000);
  }
  function lliscar(pista) {
    var x0 = null, y0 = 0;
    pista.addEventListener('touchstart', function (e) { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    pista.addEventListener('touchend', function (e) {
      if (x0 == null) { return; }
      var dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) { ves(ara + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); if (passi) { commutaPassi(true); } }
    }, { passive: true });
  }
  function boto(cls, text, label, fn) {
    var b = el('button', 'pr-b ' + cls, text);
    b.type = 'button'; b.title = label; b.setAttribute('aria-label', label);
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(); moviment(); });
    return b;
  }

  function munta(act) {
    dies = [diaPortada(act), diaMapa(act), diaCota(), diaHabitual(), diaRecord(), diaMuntanya(), diaAbansAra(), diaFinal()].filter(Boolean);
    arrel = el('div', 'pr');
    arrel.setAttribute('role', 'dialog');
    arrel.setAttribute('aria-modal', 'true');
    arrel.setAttribute('aria-label', L.titol);
    arrel.setAttribute('translate', 'no');
    arrel.tabIndex = -1;
    var dalt = el('div', 'pr-dalt');
    var h = document.querySelector('header h1');
    dalt.appendChild(el('span', 'pr-marca-p', h ? h.textContent.trim() : ''));
    botons.compte = el('span', 'pr-compte');
    botons.compte.setAttribute('aria-live', 'polite');
    dalt.appendChild(botons.compte);
    var eines = el('span', 'pr-eines');
    botons.passi = boto('pr-passi-b', '▶', L.auto, function () { commutaPassi(); });
    botons.passi.setAttribute('aria-pressed', 'false');
    eines.appendChild(botons.passi);
    var d = document.documentElement;
    if (d.requestFullscreen || d.webkitRequestFullscreen) { eines.appendChild(boto('pr-pc', '⛶', L.pc, function () { pantallaCompleta(!enPantallaCompleta()); })); }
    eines.appendChild(boto('pr-tanca', '×', L.tanca, tanca));
    dalt.appendChild(eines);
    arrel.appendChild(dalt);
    botons.temps = el('span', 'pr-temps');
    arrel.appendChild(botons.temps);
    var pista = el('div', 'pr-pista');
    dies.forEach(function (x) { x.setAttribute('aria-hidden', 'true'); pista.appendChild(x); });
    arrel.appendChild(pista);
    arrel.appendChild(boto('pr-fl pr-fl-e', '‹', L.ant, function () { ves(ara - 1, -1); if (passi) { commutaPassi(true); } }));
    arrel.appendChild(boto('pr-fl pr-fl-d', '›', L.seg, function () { ves(ara + 1, 1); if (passi) { commutaPassi(true); } }));
    botons.punts = el('div', 'pr-punts');
    dies.forEach(function (x, i) {
      botons.punts.appendChild(boto('pr-punt', '', f(L.ves, i + 1) + ' · ' + x.getAttribute('aria-label'), function () { ves(i, i < ara ? -1 : 1); if (passi) { commutaPassi(true); } }));
    });
    arrel.appendChild(botons.punts);
    lliscar(pista);
    arrel.addEventListener('mousemove', moviment);
    arrel.addEventListener('focusin', moviment);
    arrel.addEventListener('touchstart', moviment, { passive: true });
    document.body.appendChild(arrel);
    document.documentElement.classList.add('pr-obert');
    document.addEventListener('keydown', tecla);
    if (tactil) { try { history.pushState({ presenta: 1 }, ''); historial = true; window.addEventListener('popstate', enrere); } catch (e) {} }
    ara = 0;
    ves(0, 1);
    moviment();
    arrel.focus();
    if (/[#&]passi\b/.test(location.hash)) { commutaPassi(true); }
  }

  function tanca() {
    if (!arrel) { return; }
    commutaPassi(false);
    clearTimeout(amagaCursor);
    document.removeEventListener('keydown', tecla);
    pantallaCompleta(false);
    arrel.remove(); arrel = null; dies = [];
    document.documentElement.classList.remove('pr-obert');
    var netejaHash = function () { if (/^#presenta/.test(location.hash) && history.replaceState) { history.replaceState(null, '', location.pathname + location.search); } };
    window.removeEventListener('popstate', enrere);
    if (historial) {   // tancada amb ×, Esc o el passi: es treu l'entrada que s'havia afegit a l'historial
      historial = false;
      var torna = function () { window.removeEventListener('popstate', torna); netejaHash(); };
      window.addEventListener('popstate', torna);
      history.back();
    } else { netejaHash(); }
    if (focusAbans && focusAbans.focus) { focusAbans.focus(); }
  }

  // Espera que la portada hagi pintat les xifres d'avui (si s'obre amb #presenta abans que arribin les dades)
  window.presenta = function () {
    if (arrel) { return; }
    focusAbans = document.activeElement;
    var inici = Date.now(), abans = null;
    // les xifres de la portada compten fins al seu valor (1,1 s): s'espera que el text no canviï durant 300 ms
    (function prova() {
      var ara = ple('e-sup') + '|' + ple('e-cota') + '|' + txt('avanc-s');
      if ((!ple('e-sup') || ara !== abans) && Date.now() - inici < 10000) { abans = ara; setTimeout(prova, 300); return; }
      var pre = window.dadesPrecarregades && window.dadesPrecarregades('dades/actual.json');
      (pre || fetch('dades/actual.json').then(function (r) { return r.json(); }))
        .then(function (a) { return a; }, function () { return null; })
        .then(function (a) { if (!arrel) { munta(a); } });
    })();
  };
  window.tancaPresentacio = tanca;
})();
