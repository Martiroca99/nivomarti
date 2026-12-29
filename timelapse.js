/* La temporada setmana a setmana: timelapse dels mapes de neu setmanals (dades/timelapse/, scripts/timelapse_neu.py).
 * Pensat per al mòbil: no es baixa res fins que el bloc és a prop de la pantalla, i dels fotogrames només es
 * baixen el que es mostra i els dos següents (en reproduir). */
(function () {
  var bloc = document.getElementById('tl-bloc');
  if (!bloc) { return; }
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var PAS_MS = 700;
  var el = function (id) { return document.getElementById(id); };
  var sel = el('tl-temporada'), llis = el('tl-lliscador'), boto = el('tl-play'), capa = el('tl-capa');
  var idx = null, fotos = [], actual = -1, temporitzador = null, demanat = 0;
  var cau = {};      // fitxer -> Promise de la imatge carregada
  // A l'ordinador el bloc fa ~1.130 px d'ample: s'hi fan servir els fotogrames HD (2.000 px) on n'hi ha; al mòbil, els lleugers
  var HD = window.matchMedia('(min-width: 701px)').matches;
  function fitxer(f) { return HD && f.hd ? f.hd : f.f; }

  function dataText(d, ambAny) {
    var p = d.split('-');
    return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1] + (ambAny ? ' ' + p[0] : '');
  }
  function nomTemp(a) { a = Number(a); return a + '-' + String(a + 1).slice(2); }
  function km2(ha) { return Math.round(ha / 100).toLocaleString('ca-ES'); }

  // La neu es pinta en cian clar sobre la imatge real, com al comparador «Abans i ara» (cian 22d3ee al 55 % sobre la
  // neu blanca de la foto): els PNG són blaus (els mateixos de la crònica) i el color es canvia al navegador (comu.js).
  var CIAN = [133, 231, 246], ALFA_NEU = 235, ALFA_CLAPES = 150;
  function carrega(f) {
    if (!cau[f]) {
      var url = window.pngNeuColor ? window.pngNeuColor(f, CIAN, ALFA_NEU, ALFA_CLAPES).then(function (u) { return u || f; }, function () { return f; })
        : Promise.resolve(f);
      cau[f] = url.then(function (u) {
        return new Promise(function (ok, ko) {
          var im = new Image();
          im.decoding = 'async';
          im.onload = function () { ok(u); };
          im.onerror = function () { delete cau[f]; ko(f); };
          im.src = u;
        });
      });
    }
    return cau[f];
  }

  // Mateixos llindars que la resta de la portada: 90 % vist per donar un total («Abans i ara») i almenys la meitat per donar una xifra
  var VIST_TOT = 90;
  function pocVista(f) { return f.vist != null && f.vist < 0.5; }
  function mostra(i) {
    if (!fotos.length) { return; }
    i = Math.max(0, Math.min(fotos.length - 1, i));
    actual = i;
    llis.value = i;
    boto.style.setProperty('--p', fotos.length > 1 ? (i / (fotos.length - 1) * 100).toFixed(1) + '%' : '0%');   // estil.css: el botó s'omple mentre reprodueix
    var bs = el('tl-barres');
    if (bs) { [].forEach.call(bs.children, function (b, k) { b.classList.toggle('passada', k <= i); b.classList.toggle('actual', k === i); }); }
    var f = fotos[i], torn = ++demanat;
    el('tl-data').textContent = dataText(f.d, true);
    el('tl-ara').hidden = !f.ara;     // darrer fotograma: la darrera imatge (la de la targeta i «Abans i ara»)
    // neu_ha és només la neu vista: amb setmanes tapades no és el total del Pirineu
    var pv = f.vist != null ? Math.round(f.vist * 100) : 100;
    el('tl-xifra').textContent = pocVista(f) ? '· massa núvols: només es veia el ' + pv + '\u00a0% del terreny'
      // El de la darrera imatge és el total de la targeta: la part tapada ja hi va estimada
      : f.neu_ha == null ? '' : f.ara && pv < 100 ? '· ' + km2(f.neu_ha) + '\u00a0km² amb neu (estimació; es veia el ' + pv + '\u00a0% del terreny)' : pv < VIST_TOT ? '· almenys ' + km2(f.neu_ha) + '\u00a0km² amb neu (es veia el ' + pv + '\u00a0% del terreny)' : '· ' + km2(f.neu_ha) + '\u00a0km² amb neu';
    var lent = setTimeout(function () { if (torn === demanat) { el('tl-carrega').hidden = false; } }, 250);
    carrega(fitxer(f)).then(function (u) {
      if (torn !== demanat) { return; }
      capa.src = u;
      return true;
    }, function () { return false; }).then(function (ok) {
      clearTimeout(lent);
      if (torn !== demanat) { return; }
      // Si no ha arribat, el mapa de la setmana d'abans no es pot quedar sota la data nova
      if (ok === false) { capa.removeAttribute('src'); }
      var c = el('tl-carrega'); c.textContent = ok === false ? 'No s\'ha pogut carregar el mapa.' : 'Carregant…'; c.hidden = ok !== false;
      c.style.top = ok === false ? 'auto' : ''; c.style.bottom = ok === false ? '10px' : '';   // a baix: a dalt hi ha el rètol amb la data
    });
    for (var k = 1; k <= 2; k++) { if (fotos[i + k]) { carrega(fitxer(fotos[i + k])).catch(function () {}); } }
  }

  function atura() {
    clearTimeout(temporitzador); temporitzador = null;
    boto.setAttribute('aria-pressed', 'false'); boto.textContent = '▶ Reprodueix';
  }
  function seguent() {
    // Si s'ha canviat a la pestanya «Abans i ara», la reproducció s'atura (no continuava baixant fotogrames amagada)
    var bloc = boto.closest('.pest-amagada, [hidden]');
    if (actual >= fotos.length - 1 || bloc) { atura(); return; }
    var i = actual + 1;
    // Espera que el fotograma estigui baixat abans de passar al següent (connexions lentes)
    carrega(fitxer(fotos[i])).catch(function () {}).then(function () {
      if (!temporitzador) { return; }
      mostra(i);
      temporitzador = setTimeout(seguent, PAS_MS);
    });
  }
  function reprodueix() {
    if (temporitzador) { atura(); return; }
    boto.setAttribute('aria-pressed', 'true'); boto.textContent = '⏸ Atura';
    if (actual >= fotos.length - 1) { mostra(0); }
    temporitzador = setTimeout(seguent, PAS_MS);
  }

  // Sota el lliscador, una barreta per setmana amb la superfície nevada (la mateixa xifra del rètol):
  // es veu d'un cop d'ull com ha anat la temporada i, tocant-ne una, s'hi salta.
  function barres() {
    var c = el('tl-barres');
    if (!c) {
      c = document.createElement('div'); c.className = 'tl-barres'; c.id = 'tl-barres'; c.setAttribute('aria-hidden', 'true');
      llis.parentNode.insertBefore(c, llis);
    }
    c.textContent = '';
    var max = 0;
    fotos.forEach(function (f) { if (f.neu_ha > max && !pocVista(f)) { max = f.neu_ha; } });
    c.hidden = fotos.length < 2 || !max;
    if (c.hidden) { return; }
    fotos.forEach(function (f, i) {
      var b = document.createElement('span');
      b.style.setProperty('--h', f.neu_ha != null && !pocVista(f) ? Math.max(4, Math.round(f.neu_ha / max * 100)) + '%' : '4%');
      if (f.neu_ha == null || pocVista(f)) { b.className = 'buida'; }
      b.addEventListener('click', function () { atura(); mostra(i); });
      c.appendChild(b);
    });
  }

  function triaTemporada(a) {
    atura();
    fotos = (idx.temporades[a] || []).filter(function (f) { return f.f && !f.amaga; });
    llis.max = Math.max(0, fotos.length - 1);
    llis.disabled = fotos.length < 2; boto.disabled = fotos.length < 2;
    barres();
    el('tl-ini').textContent = fotos.length ? dataText(fotos[0].d) : '';
    el('tl-fi').textContent = fotos.length > 1 ? dataText(fotos[fotos.length - 1].d) : '';
    var nota = el('tl-nota-ara');   // d'una temporada passada, l'últim fotograma no és la imatge d'ara
    if (nota) { nota.hidden = !(fotos.length && fotos[fotos.length - 1].ara); }
    mostra(fotos.length - 1);
  }

  function inicia() {
    fetch('dades/timelapse/index.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) { throw new Error(r.status); }
      return r.json();
    }).then(function (d) {
      var anys = Object.keys(d.temporades || {}).filter(function (a) { return (d.temporades[a] || []).length; }).sort().reverse();
      if (!anys.length) { return; }
      idx = d;
      if (d.mida) { el('tl-marc').style.setProperty('--ratio', d.mida[0] + ' / ' + d.mida[1]); }
      el('tl-fons').src = HD && d.fons_hd ? d.fons_hd : d.fons;
      anys.forEach(function (a) { var o = document.createElement('option'); o.value = a; o.textContent = nomTemp(a); sel.appendChild(o); });
      sel.closest('label').style.display = anys.length < 2 ? 'none' : '';
      sel.addEventListener('change', function () { triaTemporada(sel.value); });
      llis.addEventListener('input', function () { atura(); mostra(Number(llis.value)); });
      boto.addEventListener('click', reprodueix);
      bloc.hidden = false;
      triaTemporada(anys[0]);
    }).catch(function (e) {
      if (e && e.message === '404') { return; }   // encara no hi ha timelapse: el bloc queda amagat
      // comu.js hi posa el botó de tornar-ho a provar. Abans la pestanya quedava buida
      bloc.innerHTML = '<p class="carregant error">No s\'han pogut carregar els mapes setmanals.</p>'; bloc.hidden = false;
    });
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (e) {
      if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); inicia(); }
    }, { rootMargin: '400px 0px' });
    // El bloc està amagat fins que hi ha dades: s'observa el que ve just després (el títol "Evolució de la temporada")
    io.observe(bloc.nextElementSibling || bloc.parentElement);
  } else {
    inicia();
  }
})();
