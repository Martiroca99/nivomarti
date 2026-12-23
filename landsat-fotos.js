/*
 * Clima: comparador de fotos Landsat, una per hivern (img/landsat/, qualitat/landsat/fotos.py).
 * Les dues fotos triades es baixen quan el bloc és a prop de la pantalla. La cortina és la mateixa que «Abans i ara»
 * (estil.css .comparador) i la pantalla completa també (comparador-gran.js, es baixa en tocar el botó).
 */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var bloc = $('fotos'), sel = [$('lf-a'), $('lf-b')];
  if (!bloc) { return; }
  var DIR = 'img/landsat/', marc = $('lf-marc'), img = [$('lf-img-a'), $('lf-img-b')], et = [$('lf-et-a'), $('lf-et-b')];
  var rang = marc.querySelector('input'), dies = {}, gran = null, capa = '';

  function data(d) { var p = d.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString('ca-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/ del? /g, ' '); }
  // Límits de les zones: un dibuix damunt de les dues fotos. La ratlla fosca de sota fa que la clara es vegi tant sobre
  // la neu com sobre el bosc. Sense noms a la vista (embrutaven la foto): els diu l'etiqueta per a lectors de pantalla
  function dibuixaZones(m, zones) {
    var camins = zones.map(function (z) { return z.d; }).join('');
    var et = (window.tradueix || String)('Límits de les set zones nivoclimàtiques: Aran, Ribagorçana, Pallaresa, Perafita-Puigpedrós, Cadí-Moixeró, Ter-Freser i Prepirineu');
    capa = '<svg class="lf-zones" viewBox="0 0 ' + m[0] + ' ' + m[1] + '" role="img" aria-label="' + et + '"><path class="lf-vora" d="' + camins + '"/><path class="lf-ratlla" d="' + camins + '"/></svg>';
    img[1].insertAdjacentHTML('afterend', capa);
  }
  // Dies entre les dues dates sense comptar l'any: el 27 de març i el 6 de febrer en són 49
  function separacio(a, b) { var n = function (d) { var p = d.split('-').map(Number); return Date.UTC(2001, p[1] - 1, p[2]) / 864e5; }; return Math.abs(n(a) - n(b)); }
  function pinta() {
    $('lf-avis').hidden = separacio(sel[0].value, sel[1].value) <= 21;
    sel.forEach(function (s, i) {
      var d = s.value;
      et[i].innerHTML = '<span>' + data(d) + ' · ' + dies[d] + '\u00a0%</span><span class="lf-nevat"> nevat</span>';   // al mòbil, sense «nevat»: ocupava dues línies
      // La mateixa foto als dos costats no compara res
      [].forEach.call(s.options, function (o) { o.disabled = o.value === sel[1 - i].value; });
      if (img[i].getAttribute('data-dia') === d) { return; }
      img[i].setAttribute('data-dia', d);
      img[i].alt = (window.tradueix || String)('Imatge Landsat del Pirineu · ' + data(d));
      img[i].srcset = DIR + d + '_1250.webp 1250w, ' + DIR + d + '.webp 2501w';
      img[i].src = DIR + d + '_1250.webp';
    });
  }
  // Sense la llista de fotos no hi ha res per triar ni per comparar: només queda l'avís
  function mostra(si) { sel[0].closest('.comp-tria').hidden = marc.hidden = !si; }
  function error() {
    if ($('lf-error')) { return; }
    mostra(sel[0].options.length > 0);
    // L'avís comú (comu.js) torna a carregar la pàgina; aquí n'hi ha prou de tornar a demanar les fotos
    var caixa = document.createElement('div'); caixa.id = 'lf-error';
    marc.parentNode.insertBefore(caixa, marc); avisError(caixa, 'No s\'han pogut carregar les fotos.');
    caixa.addEventListener('click', function (e) {
      if (!e.target.closest('button')) { return; }
      e.stopPropagation(); caixa.remove(); mostra(true);
      img.forEach(function (im) { im.removeAttribute('data-dia'); im.removeAttribute('srcset'); im.removeAttribute('src'); });
      carrega();
    }, true);
  }
  function carrega() {
    if (sel[0].options.length) { pinta(); return; }
    fetch(DIR + 'fotos.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (r) {
      dibuixaZones(r.mida, r.zones);
      r.fotos.forEach(function (f) {
        dies[f.data] = f.pct;
        sel.forEach(function (s) { s.add(new Option(data(f.data), f.data)); });
      });
      sel[0].value = '1991-02-06'; sel[1].value = '2007-02-02';
      sel.forEach(function (s) { s.disabled = false; });
      pinta();
    }).catch(function (e) { console.warn('landsat-fotos', e); error(); });
  }
  img.forEach(function (im) { im.addEventListener('error', error); });
  sel.forEach(function (s) { s.addEventListener('change', pinta); });
  $('lf-gira').addEventListener('click', function () {
    if (!sel[0].value) { return; }
    var a = sel[0].value, b = sel[1].value;
    sel.forEach(function (s) { [].forEach.call(s.options, function (o) { o.disabled = false; }); });
    sel[0].value = b; sel[1].value = a; pinta();
  });
  rang.addEventListener('input', function () {
    var v = Number(rang.value);
    marc.style.setProperty('--tall', v + '%');
    marc.classList.toggle('nomes-ara', v < 12); marc.classList.toggle('nomes-abans', v > 88);
  });
  $('lf-amplia').addEventListener('click', function () {
    if (!img[0].naturalWidth || !img[1].naturalWidth) { return; }
    function obre() {
      window.CompGran.obre({
        a: img[0].currentSrc, b: img[1].currentSrc, hdA: DIR + sel[0].value + '.webp', hdB: DIR + sel[1].value + '.webp',
        etA: et[0].textContent, etB: et[1].textContent, ratio: img[0].naturalWidth / img[0].naturalHeight, p: Number(rang.value) / 100, capa: capa,
        enTancar: function (p) { rang.value = (p * 100).toFixed(1); rang.dispatchEvent(new Event('input')); }
      });
    }
    if (window.CompGran) { obre(); return; }
    gran = gran || new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = 'comparador-gran.js?v=5'; s.onload = ok;
      s.onerror = function () { gran = null; ko(); }; document.head.appendChild(s);
    });
    gran.then(obre, function () {});
  });
  if (!('IntersectionObserver' in window)) { carrega(); return; }
  var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); carrega(); } }, { rootMargin: '200px 0px' });
  io.observe(bloc);
})();
