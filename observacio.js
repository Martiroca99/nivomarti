// Observació en directe: InfoGruixNEU (ICGC), estacions XEMA (Meteocat), BPA (ICGC) i webcams (Projecte 4 Estacions).
// Totes les fonts són públiques, sense clau i permeten la consulta des del navegador (CORS), així que no cal
// cap pas al workflow: les dades es demanen cada cop que algú obre la pestanya.
(function () {
  function dEl(a, d) { return window.elDia ? window.elDia(a, d) : a + ' ' + d; }      // «l'11 de gener», no «el 11» (comu.js)
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var XEMA_DADES = 'nzvn-apee', XEMA_ESTACIONS = 'yqwd-vj5e';
  var BPA_API = 'https://bpa.icgc.cat/api/apiext/butlletiglobal?id=512&values=';
  var CAMS = 'https://app.projecte4estacions.com/snapshots/';
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var ALT_MIN_XEMA = 1400;   // només estacions d'alta muntanya (les baixes donen soroll de pocs cm)
  var V_GRUIX = '38', V_TEMP = '32', V_VENT = ['30', '48', '46'];   // vent a 10 m, 6 m o 2 m (el primer que hi hagi)

  // Estacions InfoGruixNEU (ICGC) i el codi de l'estació automàtica XEMA equivalent (altituds de les metadades del Meteocat)
  var GRUIX = [
    ['sasseuva', 'Sasseuva', 2226, 'NO', 'Aran - Franja Nord Pallaresa', 'Z6'],
    ['boi', 'Boí', 2537, 'NO', 'Ribagorçana - Vall Fosca', 'Z2'],
    ['bonaigua', 'Bonaigua', 2262, 'O', 'Aran - Franja Nord Pallaresa', 'Z1'],
    ['certascan', 'Certascan', 2398, 'S', 'Aran - Franja Nord Pallaresa', 'Z5'],
    ['cadi', 'Cadí Nord', 2145, 'N', 'Vessant Nord Cadí-Moixeró', 'Z9'],
    ['malniu', 'Malniu', 2229, 'SE', 'Perafita-Puigpedrós', 'Z3'],
    ['nuria', 'Núria', 1971, 'S', 'Ter-Freser', 'DG'],
    ['pastuira', 'Pastuïra', 2000, 'S', 'Ter-Freser', null]
  ];

  // Càmeres del Projecte 4 Estacions: [id, nom, lloc, altitud]
  var WEBCAMS = [
    ['pas-casa', 'Pas de la Casa', "Port d'Envalira - Encamp", 2503],
    ['porte-mine-haut', "Estació d'esquí de Portè Pimorent", 'Portè i Pimorent - Alta Cerdanya', 2479],
    ['refugiamitges', "Refugi d'Amitges", 'Espot - Pallars Sobirà', 2365],
    ['picdelcubil', "Estació d'esquí Pal Arinsal", 'Pic del Cubil - La Massana', 2364],
    ['formiguera-mauri', "Estació d'esquí de Formiguera", 'Formiguera - Capcir', 2320],
    ['peulla', 'La Peülla', 'Alt Àneu - Pallars Sobirà', 2300],
    ['boi-taull-mulleres', 'Boí Taüll - Cap de Mulleres', 'La Vall de Boí - Alta Ribagorça', 2280],
    ['refugicolomers', 'Refugi de Colomèrs', "Naut Aran - Val d'Aran", 2135],
    ['font-romeu', "Estació d'esquí de Font Romeu", 'Font Romeu - Alta Cerdanya', 2126],
    ['refugimalniu', 'Refugi de Malniu', 'Meranges - Cerdanya', 2125],
    ['portdelcomte1', 'Port del Comte - El Querol', 'La Coma i La Pedra - Solsonès', 2110],
    ['portdelcomte-sucre', 'Port del Comte - Retorn Sucre', 'La Coma i La Pedra - Solsonès', 2100],
    ['bonaigua', 'Port de la Bonaigua', 'Alt Àneu - Pallars Sobirà', 2070],
    ['les-angles', "Estació d'esquí dels Angles", 'Els Angles - Capcir', 2015],
    ['lles-estacio', "Estació d'esquí i muntanya Lles de Cerdanya", 'Lles de Cerdanya - Cerdanya', 1960],
    ['tuixentlavansa', "Estació d'esquí Tuixent - La Vansa", 'Josa i Tuixent - Alt Urgell', 1930],
    ['aransa-estacio', "Estació d'esquí i muntanya d'Aransa", 'Aransa - Cerdanya', 1895],
    ['cambra-asa-oree', "Estació d'esquí de Cambra d'Asa", 'Eina - Alta Cerdanya', 1885],
    ['portdelcomte-debutants', "Estació d'esquí Port del Comte", 'La Coma i La Pedra - Solsonès', 1800],
    ['refugirasos', 'Refugi Rasos de Peguera', 'Castellar del Riu - Berguedà', 1760],
    ['santjoan-estacio', "Estació d'esquí Sant Joan de l'Erm", 'Montferrer i Castellbò - Alt Urgell', 1725],
    ['viros-estacio', "Estació d'esquí Virós-Vallferrera", 'Alins - Pallars Sobirà', 1680],
    ['montgarri', 'Montgarri', "Naut Aran - Val d'Aran", 1650],
    ['vall-isil', 'Sorpe', 'Alt Àneu - Pallars Sobirà', 1640],
    ['espitau-vielha', 'Espitau de Vielha', "Vielha - Val d'Aran", 1620],
    ['taull', 'Taüll', 'La Vall de Boí - Alta Ribagorça', 1550],
    ['meranges', 'Meranges', 'Meranges - Cerdanya', 1550],
    ['llivia', 'Cereja', 'Llívia - Cerdanya', 1350],
    ['boi', 'Boí', 'La Vall de Boí - Alta Ribagorça', 1270],
    ['planoles', 'Can Fosses', 'Planoles - Ripollès', 1265],
    ['pedraforca', 'Pedraforca - Saldes', 'Saldes - Berguedà', 1265],
    ['areu', 'Àreu', 'Àreu - Pallars Sobirà', 1250],
    ['erill', 'Erill la Vall', 'La Vall de Boí - Alta Ribagorça', 1250],
    ['tuixentpoble', 'Tuixent', 'Josa i Tuixent - Alt Urgell', 1195],
    ['mollo', 'Molló', 'Molló - Ripollès', 1190],
    ['isil', 'Isil', 'Alt Àneu - Pallars Sobirà', 1165],
    ['bolvir', 'Bolvir', 'Bolvir - Cerdanya', 1140],
    ['ribes', 'Ribes de Freser', 'Ribes de Freser - Ripollès', 1140],
    ['bellver', 'Bellver de Cerdanya', 'Bellver - Cerdanya', 1080],
    ['andorralavella', 'Andorra la Vella', 'Andorra - Andorra la Vella', 1050],
    ['vilac', 'Vilac', "Vielha e Mijaran - Val d'Aran", 1040],
    ['vilaller', 'Vilaller', 'Vilaller - Alta Ribagorça', 985],
    ['vielha', 'Vielha e Mijaran', "Vielha e Mijaran - Val d'Aran", 980],
    ['esterri', "Esterri d'Àneu", "Esterri d'Àneu - Pallars Sobirà", 950],
    ['casesaltesdeposada', 'Cases Altes de Posada', 'Navès - Vall de Lord - Solsonès', 825],
    ['mirambell', 'Mirambell', 'Bassella - Alt Urgell', 680],
    ['canelles', 'Canelles', 'Fígols i Alinyà - Alt Urgell', 600],
    ['beget', 'Beget', 'Camprodon - Ripollès', 540]
  ];

  var GRAUS = { 1: ['Feble', '#ccff66'], 2: ['Moderat', '#ffff00'], 3: ['Marcat', '#ff9900'], 4: ['Fort', '#ff0000'], 5: ['Molt fort', ''] };

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fosc() { var t = document.documentElement.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function json(u) { return fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }); }
  function socrata(taula, params) {
    var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return json(SOCRATA + taula + '.json?' + q);
  }
  // Les lectures XEMA estan en temps universal
  function dataXema(s) { return new Date(s.replace(/\.\d+$/, '') + 'Z'); }
  function isoUTC(d) { return d.toISOString().slice(0, 19); }
  function hora(d) {
    var avui = new Date().toDateString() === d.toDateString();
    if (LG === 'es' || LG === 'en') {   // ja en l'idioma de la pàgina: el traductor de text no sap girar «avui 12:00»
      var loc = LG === 'es' ? 'es-ES' : 'en-GB', hh = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
      return (avui ? (LG === 'es' ? 'hoy' : 'today') : d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })) + ' ' + hh;
    }
    var h = d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' });
    return avui ? 'avui ' + h : d.getDate() + ' ' + MESOS[d.getMonth()] + ' ' + h;
  }
  var LG = (document.documentElement.lang || 'ca').slice(0, 2);
  function lectura(d) { return ({ es: 'Lectura: ', en: 'Reading: ' }[LG] || 'Lectura: ') + hora(d); }
  function dataCat(iso) { var p = iso.split('-'); return Number(p[2]) + ' ' + MESOS[Number(p[1]) - 1] + ' ' + p[0]; }
  function error(el, txt) { el.innerHTML = '<p class="carregant error">' + esc(txt) + '</p>'; }   // mateix avís que a la resta del web (comu.js hi afegeix «Torna-ho a provar»)

  // ---------- Pestanyes ----------
  var inicials = {}, botons = Array.prototype.slice.call(document.querySelectorAll('#observacio [role=tab]'));
  function activa(b) {
    botons.forEach(function (x) {
      var sel = x === b;
      x.setAttribute('aria-selected', sel); x.tabIndex = sel ? 0 : -1;
      $(x.getAttribute('aria-controls')).hidden = !sel;
    });
    var id = b.getAttribute('aria-controls');
    if (!inicials[id]) { inicials[id] = true; INIT[id](); }
  }
  botons.forEach(function (b, i) {
    b.addEventListener('click', function () { activa(b); });
    b.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (d) { var n = botons[(i + d + botons.length) % botons.length]; n.focus(); activa(n); }
    });
  });

  // ---------- 1. InfoGruixNEU ----------
  function initGruix() {
    var selE = $('g-estacio'), selT = $('g-temporada');
    GRUIX.forEach(function (g, i) { selE.add(new Option(g[1] + ' (' + nf(g[2]) + '\u00a0m)', i)); });
    var ara = new Date(), a0 = ara.getMonth() >= 8 ? ara.getFullYear() : ara.getFullYear() - 1;
    for (var a = a0; a >= 1985; a--) {
      var codi = String(a % 100).padStart(2, '0') + String((a + 1) % 100).padStart(2, '0');
      selT.add(new Option(a + '-' + String((a + 1) % 100).padStart(2, '0'), codi));
    }
    var img = $('g-img');
    img.addEventListener('error', function () {
      img.hidden = true;
      $('g-enllac').insertAdjacentHTML('afterend', '<p class="carregant estat-buit" id="g-no">No s\'ha pogut carregar el gràfic de l\'ICGC, o no n\'hi ha cap d\'aquesta estació per a la temporada triada.</p>');
    });
    function pinta() {
      var g = GRUIX[selE.value], url = 'https://app.icgc.cat/allauscomact/gruixos/gruixos' + selT.value + '_' + g[0] + '.png';
      var no = $('g-no'); if (no) { no.remove(); }
      img.hidden = false;
      img.src = url + (selT.selectedIndex === 0 ? '?d=' + new Date().toISOString().slice(0, 10) : '');
      $('g-enllac').href = 'https://app.icgc.cat/web/ca/allaus_gruix_neu_v3.php?e=' + g[0];
      $('g-alt').textContent = g[1] + ' · ' + nf(g[2]) + '\u00a0m';
      $('g-info').textContent = 'Orientació ' + g[3] + ' · ' + g[4];
      araEstacio(g, false);
    }
    // Gruix d'ara de l'estació triada (l'última lectura, com a meteo.cat). En directe: es torna a demanar cada 10 min (xemaViu).
    function araEstacio(g, refresc) {
      var v = $('g-ara'), d = $('g-ara-d');
      if (!g[5]) { v.textContent = '–'; d.textContent = 'Estació manual: sense sensor automàtic'; return; }
      if (!refresc) { v.textContent = '…'; d.textContent = ''; }
      socrata(XEMA_DADES, { codi_estacio: g[5], codi_variable: V_GRUIX, $order: 'data_lectura DESC', $limit: 192 }).then(function (r) {
        if (selE.value !== String(GRUIX.indexOf(g))) { return; }
        var s = netejaGruix(r.map(function (l) { return { x: dataXema(l.data_lectura).getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }; }).reverse()), u = gruixAra(s);
        if (!u) { v.textContent = '–'; d.textContent = 'Sense lectures recents'; return; }
        v.textContent = nf(u.y) + '\u00a0cm';
        d.textContent = lectura(new Date(u.x)) + ' · XEMA ' + g[5];
      }).catch(function () { if (!refresc) { v.textContent = '–'; d.textContent = 'No s\'han pogut obtenir les dades'; } });
    }
    selE.addEventListener('change', pinta); selT.addEventListener('change', pinta);
    pinta();
    if (window.xemaViu) { xemaViu(function () { if (!$('p-gruix').hidden) { araEstacio(GRUIX[selE.value], true); } }); }
  }

  // ---------- 2. Estacions XEMA (Meteocat) ----------
  var grafXema = null, estXema = {}, triadaXema = null;
  function initXema() {
    taulaXema(false);
    // En directe: la taula (i el gràfic de l'estació triada) es tornen a demanar cada 10 min mentre la pestanya és visible
    if (window.xemaViu) { xemaViu(function () { if (!$('p-xema').hidden) { taulaXema(true); } }); }
  }
  function taulaXema(refresc) {
    var cos = $('x-files'), desde = isoUTC(new Date(Date.now() - 2 * 86400000));
    var desde4 = isoUTC(new Date(Date.now() - 4 * 86400000));   // el gruix, 4 dies: per trobar-hi trams validats (netejaGruix)
    socrata(XEMA_DADES, {
      $select: 'codi_estacio, max(data_lectura) as ultima',
      $where: "codi_variable='" + V_GRUIX + "' AND data_lectura > '" + desde + "'",
      $group: 'codi_estacio'
    }).then(function (r) {
      var codis = r.map(function (x) { return x.codi_estacio; });
      if (!codis.length) { throw new Error('buit'); }
      var llista = "('" + codis.join("','") + "')";
      return Promise.all([
        socrata(XEMA_ESTACIONS, { $where: 'codi_estacio in ' + llista, $limit: 500 }),
        socrata(XEMA_DADES, {
          $select: 'codi_estacio, codi_variable, valor_lectura, data_lectura, codi_estat',
          $where: 'codi_estacio in ' + llista + " AND ((codi_variable='" + V_GRUIX + "' AND data_lectura > '" + desde4 + "') OR (codi_variable in ('" + [V_TEMP].concat(V_VENT).join("','") + "') AND data_lectura > '" + desde + "'))",
          $order: 'data_lectura DESC', $limit: 50000
        })
      ]);
    }).then(function (res) {
      estXema = {};
      res[0].forEach(function (e) { estXema[e.codi_estacio] = { codi: e.codi_estacio, nom: e.nom_estacio, alt: window.altXema(e.altitud), comarca: e.nom_comarca, v: {} }; });
      res[1].forEach(function (l) {      // ordenat de més nou a més antic: ens quedem la primera lectura de cada variable
        var e = estXema[l.codi_estacio]; if (!e) { return; }
        if (l.codi_variable === V_GRUIX) { (e.sg = e.sg || []).unshift({ x: dataXema(l.data_lectura).getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); return; }
        if (e.v[l.codi_variable]) { e.v[l.codi_variable].tot.push(Number(l.valor_lectura)); return; }
        e.v[l.codi_variable] = { val: Number(l.valor_lectura), t: dataXema(l.data_lectura), tot: [Number(l.valor_lectura)] };
      });
      Object.keys(estXema).forEach(function (k) {   // gruix: última lectura bona després de treure les errònies del sensor
        var e = estXema[k], s = e.sg ? netejaGruix(e.sg) : [], u = gruixAra(s);
        if (u) { e.v[V_GRUIX] = { val: u.y, t: new Date(u.x) }; }
      });
      var llista = Object.keys(estXema).map(function (k) { return estXema[k]; })
        .filter(function (e) { return e.alt >= ALT_MIN_XEMA; }).sort(function (a, b) { return b.alt - a.alt; });
      var maxG = Math.max.apply(null, llista.map(function (e) { return e.v[V_GRUIX] ? e.v[V_GRUIX].val : 0; }).concat([1]));
      cos.innerHTML = llista.map(function (e) {
        var g = e.v[V_GRUIX], t = e.v[V_TEMP], w = null;
        V_VENT.forEach(function (c) { if (!w && e.v[c]) { w = e.v[c]; } });
        var gv = g ? Math.max(0, g.val) : null, glacat = w && window.XemaMapa && XemaMapa.glacat(w.tot);   // glaçat: marca zero, però no és calma
        return '<tr data-codi="' + esc(e.codi) + '" tabindex="0"><td><b>' + esc(e.nom.replace(/\s*\([\d.]+ m\)/, '')) + '</b> <span style="color:var(--suau);font-size:.8rem">' + esc(e.comarca || '') + '</span></td>' +
          '<td class="n">' + nf(e.alt) + '\u00a0m</td>' +
          '<td class="n">' + (gv == null ? '–' : nf(gv) + '\u00a0cm<span class="barra-neu" style="width:' + Math.round(50 * gv / maxG) + 'px"></span>') + '</td>' +
          '<td class="n">' + (t ? nf(t.val, 1) + '\u00a0°C' : '–') + '</td>' +
          '<td class="n">' + (glacat ? '<span title="' + esc(XemaMapa.TXT_GLACAT) + '">sense dada</span>' : w ? nf(w.val * 3.6) + '\u00a0km/h' : '–') + '</td>' +
          '<td>' + (g ? hora(g.t) : '–') + '</td></tr>';
      }).join('');
      Array.prototype.forEach.call(cos.querySelectorAll('tr'), function (tr) {
        function tria() {
          serieXema(tr.getAttribute('data-codi'));
          // El gràfic és sota la taula: sense anar-hi, tocar una estació semblava que no fes res
          var g = $('x-graf').closest('.grafic'), r = g && g.getBoundingClientRect(), barra = document.querySelector('.barra-app');
          // Si ja es veu sencer (a l'ordinador, comparant estacions), la pàgina no es mou
          if (g && (r.top < 60 || r.bottom > window.innerHeight - (barra ? barra.offsetHeight : 0))) { g.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }
        }
        tr.addEventListener('click', tria);
        tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') { tria(); } });
      });
      if (llista.length) { serieXema(refresc && estXema[triadaXema] ? triadaXema : llista[0].codi); }
    }).catch(function () {
      if (refresc) { return; }   // si un refresc falla, es queden les dades que ja hi havia
      var txt = 'No s\'han pogut carregar les dades de la XEMA.', wrap = cos.closest('.taula-wrap');
      if (!wrap) { cos.innerHTML = '<tr><td colspan="6" class="carregant error">' + txt + '</td></tr>'; return; }
      // Sense dades: un sol avís a l'amplada del bloc (no una fila de taula més ampla que el mòbil) i sense el gràfic buit
      wrap.insertAdjacentHTML('beforebegin', '<p class="carregant error">' + txt + '</p>');
      wrap.hidden = true;
      var g = wrap.nextElementSibling; if (g && g.classList.contains('grafics')) { g.hidden = true; }
    });
  }

  function serieXema(codi) {
    var e = estXema[codi]; if (!e) { return; }
    // El gràfic d'abans no es pot quedar sota el títol d'una altra estació, ni mentre arriba el nou ni si falla
    if (grafXema && triadaXema !== codi) { grafXema.destroy(); grafXema = null; }
    triadaXema = codi;
    Array.prototype.forEach.call(document.querySelectorAll('#x-files tr'), function (tr) { tr.classList.toggle('triada', tr.getAttribute('data-codi') === codi); });
    // La frase, en un node a part: amb el nom i l'altitud davant, idioma.js no la trobava al diccionari
    $('x-titol').innerHTML = esc(e.nom.replace(/\s*\([\d.]+ m\)/, '')) + ' (' + nf(e.alt) + '\u00a0m) · <span>gruix de neu i temperatura dels últims 15 dies</span>';
    var fitxa = window.XemaMapa && XemaMapa.fitxa(codi), enllac = $('x-fitxa');
    if (enllac) { enllac.hidden = !fitxa; if (fitxa) { enllac.querySelector('a').href = fitxa; } }
    socrata(XEMA_DADES, {
      $select: 'codi_variable, valor_lectura, data_lectura, codi_estat',
      $where: "codi_estacio='" + codi + "' AND codi_variable in ('" + V_GRUIX + "','" + V_TEMP + "') AND data_lectura > '" + isoUTC(new Date(Date.now() - 15 * 86400000)) + "'",
      $order: 'data_lectura', $limit: 5000
    }).then(function (r) {
      if (typeof Chart === 'undefined' || triadaXema !== codi) { return; }   // mentrestant se n'ha triat una altra
      var gruix = [], temp = [];
      r.forEach(function (l) {
        var p = { x: dataXema(l.data_lectura).getTime(), y: Number(l.valor_lectura) };
        if (l.codi_variable === V_GRUIX) { p.y = Math.max(0, p.y); p.v = l.codi_estat === 'V'; gruix.push(p); } else { temp.push(p); }
      });
      gruix = netejaGruix(gruix);   // només treu els pics impossibles: la corba és la mateixa que la de meteo.cat i acaba en el gruix de la taula
      var c = fosc() ? '#9aabc2' : '#5b6475', gr = fosc() ? 'rgba(154,171,194,.15)' : 'rgba(91,100,117,.12)';
      var neu = fosc() ? '#5aa2ff' : '#1f6feb';
      if (grafXema) { grafXema.destroy(); }
      grafXema = new Chart($('x-graf'), {
        type: 'line',
        data: { datasets: [
          { label: 'Gruix de neu (cm)', data: gruix, yAxisID: 'y', borderColor: neu, backgroundColor: neu + '33', fill: true, pointRadius: 0, borderWidth: 2, tension: .2 },
          { label: 'Temperatura (°C)', data: temp, yAxisID: 'y1', borderColor: '#e5484d', backgroundColor: '#e5484d', pointRadius: 0, borderWidth: 1.2, tension: .2 }
        ] },
        options: {
          locale: 'ca-ES', responsive: true, maintainAspectRatio: false, animation: { duration: 300 },
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { labels: { color: c, boxWidth: 12 } },
            tooltip: { callbacks: { title: function (it) { return it.length ? hora(new Date(it[0].raw.x)) : ''; } } } },
          scales: {
            x: { type: 'time', time: { unit: 'day' }, ticks: { color: c, callback: function (v) { var d = new Date(v); return d.getDate() + ' ' + MESOS[d.getMonth()]; } }, grid: { color: gr } },
            y: { beginAtZero: true, suggestedMax: 10, position: 'left', title: { display: true, text: 'cm', color: c }, ticks: { color: c }, grid: { color: gr } },
            y1: { position: 'right', title: { display: true, text: '°C', color: c }, ticks: { color: c }, grid: { drawOnChartArea: false } }
          }
        }
      });
    }).catch(function () { if (triadaXema !== codi || grafXema) { return; } $('x-titol').textContent = e.nom + ' · no s\'ha pogut carregar la sèrie'; });
  }

  // ---------- 3. BPA ----------
  function initBpa() {
    var cont = $('b-zones');
    json(BPA_API + Bpa.avui() + ';1').then(function (zones) {
      zones = Bpa.vigents(zones);
      var z0 = zones[0];
      $('b-dates').textContent = 'Butlletí emès ' + dEl('el', dataCat(z0.databutlleti)) + (z0.datavalidesabutlleti ? ' · vàlid fins ' + dEl('al', dataCat(z0.datavalidesabutlleti)) : '') + '.';
      cont.innerHTML = zones.map(function (z) {
        var g = Bpa.grau(z), info = GRAUS[g];
        var caixa = g ? '<div class="num g' + g + '" style="' + (g < 5 ? 'background:' + info[1] : '') + '">' + g + '</div>'
                      : '<div class="num g0">–</div>';
        var nom = g ? info[0] : 'Sense grau';
        var sub = g ? Bpa.frase(z) : 'Nota informativa: llegeix-la al butlletí';
        var probs = (z.problems || []).slice().sort(function (a, b) { return (a.priority || 9) - (b.priority || 9); })
          .map(function (p) { return '<span>' + esc(p.tipus_situacio) + '</span>'; }).join('');
        var textos = [['Perill', z.perill_text], ['Estat del mantell', z.text_estat_mantell], ['Distribució', z.text_distribucio], ['Tendència', z.text_tendencia], ['', z.nota_text]]
          .filter(function (t) { return t[1] && t[1].trim(); })
          .map(function (t) { return '<p>' + (t[0] ? '<b>' + t[0] + ':</b> ' : '') + '<span lang="ca" translate="no">' + esc(t[1].trim()) + '</span></p>'; }).join(''); if (textos) { textos += (document.documentElement.lang || 'ca').slice(0, 2) !== 'ca' ? '<p class="peu bpa-nota-ca">Text oficial de l\'ICGC, només en català.</p>' : ''; }  // el text del butlletí no es tradueix (lang="ca")
        return '<div class="bpa-zona"><h3>' + esc(z.nom_zona) + '</h3>' +
          '<div class="bpa-grau">' + caixa + '<div class="nom">' + nom + '<span class="sub">' + sub + '</span></div></div>' +
          (probs ? '<div class="bpa-problemes">' + probs + '</div>' : '') +
          (textos ? '<details><summary>Llegeix el text</summary>' + textos + '</details>' : '') + '</div>';
      }).join('');
    }).catch(function (e) { error(cont, Bpa.motiu(e) || 'No s\'ha pogut carregar el butlletí. Consulta\'l directament a bpa.icgc.cat.'); });
  }

  // ---------- 4. Webcams ----------
  // Emissió en directe (HLS). Safari/iOS el reprodueixen de forma nativa; la resta, amb hls.js (vendor/).
  // El bloc comença amagat i només es mostra quan el vídeo arrenca de debò: el servidor del directe
  // del Projecte 4 Estacions de vegades cau (error 521) i no volem una caixa negra buida.
  var DIRECTE = 'https://newlive.projecte4estacions.com/live.m3u8';
  function initDirecte() {
    var v = $('c-video'), bloc = $('c-directe-bloc'), viu = false;
    if (!v || !bloc) { return; }
    function mostra() { viu = true; bloc.hidden = false; }
    function falla() { viu = false; bloc.hidden = true; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
    function engega() { v.muted = true; var p = v.play(); if (p && p.catch) { p.catch(function () {}); } }
    v.addEventListener('playing', mostra);
    if (window.Hls && Hls.isSupported()) {
      var hls = new Hls({ lowLatencyMode: true, liveSyncDurationCount: 3, manifestLoadingMaxRetry: 1 });
      hls.on(Hls.Events.MANIFEST_PARSED, function () { mostra(); engega(); });
      hls.on(Hls.Events.ERROR, function (e, d) {
        if (!d.fatal) { return; }
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); } else { hls.destroy(); falla(); }
      });
      hls.loadSource(DIRECTE); hls.attachMedia(v);
    } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
      v.addEventListener('loadedmetadata', mostra);
      v.addEventListener('error', falla);
      v.src = DIRECTE; engega();
    } else { falla(); }
    // Atura el vídeo quan la pestanya no es veu (estalvia dades) i el reprèn en tornar-hi
    botons.forEach(function (b) { b.addEventListener('click', function () { if ($('p-cams').hidden) { v.pause(); } else if (viu) { engega(); } }); });
  }

  function initCams() {
    var graella = $('c-graella'), filtre = $('c-filtre');
    var s = document.createElement('script');
    s.src = 'vendor/hls.light.min.js'; s.onload = initDirecte; s.onerror = initDirecte;
    document.head.appendChild(s);
    function pinta() {
      var min = Number(filtre.value), r = Date.now();
      graella.innerHTML = WEBCAMS.filter(function (c) { return c[3] >= min; }).map(function (c) {
        return '<a class="webcam" href="' + CAMS + c[0] + '.jpg?r=' + r + '" target="_blank" rel="noopener" title="Obre la imatge a mida completa">' +
          '<img loading="lazy" alt="' + esc(c[1]) + '" src="' + CAMS + c[0] + '-mini.jpg?r=' + r + '">' +
          '<div class="peu-cam"><b>' + esc(c[1]) + '</b><span>' + esc(c[2]) + ' · ' + nf(c[3]) + '\u00a0m</span></div></a>';
      }).join('');
    }
    // Una webcam que no respon s'amaga; si no en respon cap, un avís (no una graella buida). Si torna, es torna a veure.
    var avisCams = document.createElement('p'); avisCams.className = 'carregant error'; avisCams.hidden = true;
    avisCams.textContent = 'Les webcams no responen ara mateix.';
    graella.parentNode.insertBefore(avisCams, graella.nextSibling);
    function revisa() {
      var totes = graella.querySelectorAll('.webcam'), amagades = graella.querySelectorAll('.webcam[hidden]');
      avisCams.hidden = !(totes.length && totes.length === amagades.length);
    }
    graella.addEventListener('error', function (e) { var w = e.target.closest && e.target.closest('.webcam'); if (w) { w.hidden = true; revisa(); } }, true);
    graella.addEventListener('load', function (e) { var w = e.target.closest && e.target.closest('.webcam'); if (w && w.hidden) { w.hidden = false; revisa(); } }, true);
    filtre.addEventListener('change', function () { pinta(); revisa(); });
    pinta();
    setInterval(function () {
      if (document.hidden || $('p-cams').hidden) { return; }
      var r = Date.now();
      Array.prototype.forEach.call(graella.querySelectorAll('img'), function (im) { im.src = im.src.replace(/r=\d+/, 'r=' + r); });
    }, 5 * 60000);
  }

  var INIT = { 'p-gruix': initGruix, 'p-xema': initXema, 'p-bpa': initBpa, 'p-cams': initCams };
  // comu.js (netejaGruix, xemaViu) pot arribar més tard que aquest fitxer: quanScripts l'espera. Sense, sortia «No s'han pogut
  // obtenir les dades» i la lectura no es tornava a demanar cada 10 minuts
  var comenca = function () { if (botons.length) { activa(botons[0]); } };
  if (window.quanScripts) { window.quanScripts(comenca); } else { comenca(); }
})();
