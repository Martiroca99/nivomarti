// «D'on surt aquesta xifra»: toca una xifra d'avui (portada) i s'obre un full curt amb la imatge, la data i la font.
// Les xifres porten data-origen="<clau>" (index.html). El valor es copia del que ja hi ha a la pàgina, així el full
// diu sempre el mateix número (una sola veritat). La imatge és el mapa de neu del dia (dades/mapa_neu*.jpg, la mateixa
// imatge Sentinel-2 que la xifra), en 1200 px i 2400 px per a pantalles d'alta densitat.
// Al mòbil s'obre com a full inferior (window.fullApp, comu.js); a l'ordinador, com a diàleg petit al mig.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: {
      titol: 'D\'on surt aquesta xifra', boto: 'D\'on surt aquesta xifra?', tanca: 'Tanca',
      dada: 'Dada', zona: 'Zona', data: 'Data', font: 'Font', calc: 'Com es calcula', vis: 'Fiabilitat', estacio: 'Estació',
      peu: 'Cian: neu detectada · línia blanca: límit de les zones',
      img: 'Imatge Sentinel-2 del {d}', imgAlt: 'Mapa de neu de Sentinel-2 del {d}',
      s2: 'Sentinel-2 (ESA/Copernicus), imatges L1C harmonitzades, píxels de 10 a 20\u00a0m',
      xema: 'Servei Meteorològic de Catalunya, XEMA (dades obertes de meteo.cat)',
      viirs: 'VIIRS (NASA, servei GIBS), una imatge al dia, píxels de 500\u00a0m',
      antiga: 'La xifra és de la imatge del {a}; el mapa, de la del {b}.',
      l: { glossari: 'Més al glossari', valida: 'Com s\'ha validat', params: 'Tots els paràmetres', estat: 'Estat de validació' },
      k: {
        data: ['Última imatge clara', 'Sentinel-2 passa cada 5 dies (més sovint a la meitat est, on se solapen dues òrbites). Es fa servir l\'última imatge en què la zona es veia prou sense núvols; la fiabilitat depèn de quants dies fa i de quina part de la zona es veia.'],
        sup: ['Superfície nevada estimada', 'Es compten els píxels de la zona que el satèl·lit classifica com a neu (índex de neu NDSI). La part tapada per núvols s\'estima franja a franja d\'altitud: s\'hi suposa el mateix % de neu que a la part vista de la franja.'],
        cota: ['Cota de neu (50\u00a0%)', 'Amb el model del terreny {mdt} es calcula el % de terreny nevat a cada franja de 100\u00a0m d\'altitud i s\'hi ajusta una corba. La cota és l\'altitud on la corba passa del 50\u00a0% (Krajčí et al., 2014). Només surt si la corba s\'ajusta bé (R² ≥\u00a00,7). Si no s\'hi ajusta bé, perquè la neu és a clapes o no passa del 50\u00a0% de manera seguida, es dona on comença la neu: la primera franja amb un 20\u00a0% de terreny nevat (≈).'],
        orient: ['Cota de neu per orientació', 'El mateix càlcul que la cota de neu, però separant el terreny que mira al nord, a l\'est, al sud i a l\'oest (orientació del model del terreny {mdt}). Quan no es pot donar una cota de neu fiable, es dona on comença la neu (primera franja amb un 20\u00a0% de terreny nevat).'],
        habitual: ['Neu respecte de l\'habitual', 'La superfície nevada de Sentinel-2 de tota l\'àrea o de la zona triada, interpolada dia a dia entre imatges clares separades 15 dies o menys, dividida per la mitjana de la mateixa data a les altres temporades Sentinel-2. 100\u00a0% vol dir la neu habitual per aquesta data. La posició ordena la temporada d\'ara amb les altres que tenen valor el mateix dia, de més a menys neu; calen almenys cinc temporades per comparar.'],
        gruix: ['Gruix de neu', 'Mesura directa d\'un sensor automàtic d\'ultrasons de l\'estació, que meteo.cat publica cada 30 minuts i aquí es consulta cada 10. Es descarten els salts impossibles del sensor. És la neu en un sol punt, no a tota la zona.'],
        viirs: ['Cota de neu del dia (VIIRS)', 'La mateixa regla del 50\u00a0% que amb Sentinel-2, però amb la imatge diària de VIIRS sobre el relleu de 30\u00a0m. És menys detallada: serveix per seguir els dies entre imatges Sentinel-2. Si no coincideix amb Sentinel-2, mana Sentinel-2.']
      }
    },
    es: {
      titol: 'De dónde sale esta cifra', boto: '¿De dónde sale esta cifra?', tanca: 'Cerrar',
      dada: 'Dato', zona: 'Zona', data: 'Fecha', font: 'Fuente', calc: 'Cómo se calcula', vis: 'Fiabilidad', estacio: 'Estación',
      peu: 'Cian: nieve detectada · línea blanca: límite de las zonas',
      img: 'Imagen Sentinel-2 del {d}', imgAlt: 'Mapa de nieve de Sentinel-2 del {d}',
      s2: 'Sentinel-2 (ESA/Copernicus), imágenes L1C armonizadas, píxeles de 10 a 20\u00a0m',
      xema: 'Servei Meteorològic de Catalunya, XEMA (datos abiertos de meteo.cat)',
      viirs: 'VIIRS (NASA, servicio GIBS), una imagen al día, píxeles de 500\u00a0m',
      antiga: 'La cifra es de la imagen del {a}; el mapa, de la del {b}.',
      l: { glossari: 'Más en el glosario', valida: 'Cómo se ha validado', params: 'Todos los parámetros', estat: 'Estado de validación' },
      k: {
        data: ['Última imagen despejada', 'Sentinel-2 pasa cada 5 días (más a menudo en la mitad este, donde se solapan dos órbitas). Se usa la última imagen en la que la zona se veía lo bastante sin nubes; la fiabilidad depende de cuántos días hace y de qué parte de la zona se veía.'],
        sup: ['Superficie nevada estimada', 'Se cuentan los píxeles de la zona que el satélite clasifica como nieve (índice de nieve NDSI). La parte tapada por nubes se estima franja a franja de altitud: se le supone el mismo % de nieve que a la parte vista de la franja.'],
        cota: ['Cota de nieve (50\u00a0%)', 'Con el modelo del terreno {mdt} se calcula el % de terreno nevado en cada franja de 100\u00a0m de altitud y se ajusta una curva. La cota es la altitud donde la curva pasa del 50\u00a0% (Krajčí et al., 2014). Solo sale si la curva se ajusta bien (R² ≥\u00a00,7). Si no se ajusta bien, porque la nieve está a manchas o no pasa del 50\u00a0% de manera seguida, se da dónde empieza la nieve: la primera franja con un 20\u00a0% de terreno nevado (≈).'],
        orient: ['Cota de nieve por orientación', 'El mismo cálculo que la cota de nieve, pero separando el terreno que mira al norte, al este, al sur y al oeste (orientación del modelo del terreno {mdt}). Cuando no se puede dar una cota de nieve fiable, se da dónde empieza la nieve (primera franja con un 20\u00a0% de terreno nevado).'],
        habitual: ['Nieve respecto a lo normal', 'La superficie nevada de Sentinel-2 de toda el área o de la zona elegida, interpolada día a día entre imágenes despejadas separadas 15 días o menos, dividida por la media de la misma fecha en las otras temporadas Sentinel-2. 100\u00a0% quiere decir la nieve normal para esta fecha. La posición ordena la temporada actual con las otras que tienen valor el mismo día, de más a menos nieve; hacen falta al menos cinco temporadas para comparar.'],
        gruix: ['Espesor de nieve', 'Medida directa de un sensor automático de ultrasonidos de la estación, que meteo.cat publica cada 30 minutos y aquí se consulta cada 10. Se descartan los saltos imposibles del sensor. Es la nieve en un solo punto, no en toda la zona.'],
        viirs: ['Cota de nieve del día (VIIRS)', 'La misma regla del 50\u00a0% que con Sentinel-2, pero con la imagen diaria de VIIRS sobre el relieve de 30\u00a0m. Es menos detallada: sirve para seguir los días entre imágenes Sentinel-2. Si no coincide con Sentinel-2, manda Sentinel-2.']
      }
    },
    en: {
      titol: 'Where this figure comes from', boto: 'Where does this figure come from?', tanca: 'Close',
      dada: 'Figure', zona: 'Zone', data: 'Date', font: 'Source', calc: 'How it is calculated', vis: 'Reliability', estacio: 'Station',
      peu: 'Cyan: detected snow · white line: zone boundaries',
      img: 'Sentinel-2 image of {d}', imgAlt: 'Sentinel-2 snow map of {d}',
      s2: 'Sentinel-2 (ESA/Copernicus), harmonised L1C images, 10 to 20\u00a0m pixels',
      xema: 'Servei Meteorològic de Catalunya, XEMA (meteo.cat open data)',
      viirs: 'VIIRS (NASA, GIBS service), one image a day, 500\u00a0m pixels',
      antiga: 'The figure is from the image of {a}; the map, from the image of {b}.',
      l: { glossari: 'More in the glossary', valida: 'How it was validated', params: 'All parameters', estat: 'Validation status' },
      k: {
        data: ['Latest clear image', 'Sentinel-2 passes every 5 days (more often over the eastern half, where two orbits overlap). The latest image in which the zone was clear enough of clouds is used; reliability depends on how many days ago it was and how much of the zone could be seen.'],
        sup: ['Estimated snow-covered area', 'The pixels of the zone that the satellite classifies as snow (NDSI snow index) are counted. The part hidden by clouds is estimated band by band of elevation: it is assumed to have the same % of snow as the visible part of the band.'],
        cota: ['Snow line (50\u00a0%)', 'Using the {mdt} terrain model, the % of snow-covered ground is calculated in each 100\u00a0m elevation band and a curve is fitted. The snow line is the elevation where the curve crosses 50\u00a0% (Krajčí et al., 2014). It is shown only if the curve fits well (R² ≥\u00a00.7). If it does not fit well, because the snow is patchy or does not stay above 50\u00a0%, the figure is where the snow starts: the first band with 20\u00a0% snow-covered ground (≈).'],
        orient: ['Snow line by aspect', 'The same calculation as the snow line, but separating ground facing north, east, south and west (aspect from the {mdt} terrain model). When no reliable snow line can be given, the figure is where the snow starts (first band with 20\u00a0% snow-covered ground).'],
        habitual: ['Snow compared with normal', 'The Sentinel-2 snow-covered area of the whole study area or the chosen zone, interpolated day by day between clear images no more than 15 days apart, divided by the mean for the same date in the other Sentinel-2 seasons. 100\u00a0% means the normal snow for this date. The rank places this season among the others with a value on the same day, from most to least snow; at least five seasons are needed to compare.'],
        gruix: ['Snow depth', 'Direct measurement from the station\'s automatic ultrasonic sensor, which meteo.cat publishes every 30 minutes and is checked here every 10. Impossible sensor jumps are discarded. It is the snow at a single point, not across the whole zone.'],
        viirs: ['Snow line of the day (VIIRS)', 'The same 50\u00a0% rule as with Sentinel-2, but using the daily VIIRS image over the 30\u00a0m relief. It is less detailed: it is used to follow the days between Sentinel-2 images. If it does not match Sentinel-2, Sentinel-2 prevails.']
      }
    }
  }[lang] || null;
  if (!T) { return; }
  var pre = lang === 'ca' ? '' : lang + '/';
  // Enllaços de cada dada: [text, pàgina#àncora]
  var ENL = {
    data: [['glossari', 'com-funciona.html#glossari-sentinel-2'], ['estat', 'com-funciona.html#confianca']],
    sup: [['glossari', 'com-funciona.html#glossari-superficie'], ['valida', 'validacio.html'], ['params', 'com-funciona.html#parametres']],
    cota: [['glossari', 'com-funciona.html#glossari-cota-de-neu'], ['params', 'com-funciona.html#parametres']],
    orient: [['glossari', 'com-funciona.html#glossari-orientacio'], ['params', 'com-funciona.html#parametres']],
    habitual: [['glossari', 'com-funciona.html#glossari-habitual'], ['params', 'com-funciona.html#parametres']],
    gruix: [['glossari', 'com-funciona.html#glossari-xema']],
    viirs: [['estat', 'com-funciona.html#estat-validacio'], ['params', 'com-funciona.html#parametres']]
  };
  var SVG_I = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.01"/></svg>';
  var actual = null;
  function carregaActual() {
    if (actual) { return Promise.resolve(actual); }
    return fetch('dades/actual.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (a) { actual = a; return a; });
  }
  function dies11(t) { return window.elsDies ? window.elsDies(t) : t; }      // «de l'1 de gener», no «del 1» (comu.js)
  function dataLlarga(iso) {
    if (!iso) { return '–'; }
    var p = iso.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2]);
    try { return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang + '-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { return iso; }
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (text != null) { e.textContent = text; } return e; }
  function txt(id) { var e = document.getElementById(id); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
  // Text d'un element amb els fills separats per « · » (p. ex. «Imatge de fa 6 dies · Confiança mitjana»)
  function parts(id) { var e = document.getElementById(id); return e ? trossos(e) : ''; }
  function trossos(e) {
    var t = [];
    Array.prototype.forEach.call(e.childNodes, function (n) { var x = n.textContent.replace(/\s+/g, ' ').replace(/^[\s·]+|[\s·]+$/g, ''); if (x) { t.push(x); } });
    return t.join(' · ');
  }
  function zonaTriada() { var s = document.getElementById('sel-zona'); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].text : ''; }
  function zonaClau() { var s = document.getElementById('sel-zona'); return s ? s.value : ''; }
  function fila(dl, et, val) { if (!val) { return; } dl.appendChild(el('dt', null, et)); dl.appendChild(el('dd', null, val)); }

  // Valor tal com surt a la pàgina (mateix número, mateix format)
  function valor(clau, cont) {
    if (clau === 'orient') {
      return Array.prototype.map.call(cont.querySelectorAll('#e-orient > div'), function (d) {
        var b = d.querySelector('b'), v = b ? b.textContent.trim() : '–';
        return d.textContent.replace(v, '').trim() + ' ' + v;
      }).join(' · ');
    }
    if (clau === 'habitual') { return txt('avanc-t'); }
    var v = cont.querySelector('.valor'), d = cont.querySelector('.detall');
    return [v ? v.textContent.trim() : '', d ? trossos(d) : ''].filter(Boolean).join(' · ');
  }

  function imatge(a, clau) {
    var m = a.mapa || {}, z = zonaClau(), f = (m.zones && m.zones[z]) || m.fitxer || 'dades/mapa_neu.jpg';
    var v = a.actualitzat ? '?v=' + encodeURIComponent(a.actualitzat) : '';
    var fig = el('figure', 'or-img');
    var img = el('img');
    img.src = f.replace(/\.jpg$/, '_m.jpg') + v;
    img.srcset = f.replace(/\.jpg$/, '_m.jpg') + v + ' 1200w, ' + f + v + ' 2400w';
    img.sizes = '(max-width: 700px) 100vw, 560px';
    img.alt = dies11(T.imgAlt.replace('{d}', dataLlarga(m.data || a.data)));
    img.decoding = 'async';
    img.onerror = function () { fig.hidden = true; };
    fig.appendChild(img);
    var cap = el('figcaption');
    cap.appendChild(el('b', null, dies11(T.img.replace('{d}', dataLlarga(m.data || a.data)))));
    cap.appendChild(el('span', null, T.peu));
    fig.appendChild(cap);
    return fig;
  }

  function contingut(clau, cont, a) {
    // El relleu de cada pàgina: l'ICGC al Pirineu català; a les altres regions, Copernicus GLO-30 (scripts/regions.py)
    var mdt = window.regio ? { ca: 'Copernicus GLO-30', es: 'Copernicus GLO-30', en: 'Copernicus GLO-30' } : { ca: 'de l\'ICGC', es: 'del ICGC', en: 'ICGC' };
    var k = T.k[clau], c = el('div', 'or-full');
    c.setAttribute('translate', 'no');
    if (!(window.fullApp && window.fullApp.actiu())) { c.appendChild(el('h3', 'or-tit', T.titol)); }
    var cap = el('p', 'or-xifra');
    var etq = cont.querySelector && cont.querySelector('.etiqueta');
    cap.appendChild(el('span', 'or-et', clau !== 'habitual' && etq ? etq.textContent.replace(/\s+/g, ' ').trim() : k[0]));
    var vt = clau === 'orient' ? [valor(clau, cont)] : valor(clau, cont).split(' · '), v0 = vt.shift();
    cap.appendChild(el('b', null, v0));
    if (vt.length) { cap.appendChild(el('span', 'or-det', vt.join(' · '))); }
    c.appendChild(cap);
    var s2 = clau !== 'gruix' && clau !== 'viirs';
    if (a && window.vistaZona) { a = window.vistaZona(a, zonaClau()); }   // zona amb imatge pròpia, de l'est: no en tenim la foto de la zona
    if (s2 && a && !a.base) { c.appendChild(imatge(a, clau)); }
    var dl = el('dl', 'or-dl');
    if (clau !== 'gruix') { fila(dl, T.zona, zonaTriada()); }
    if (s2 && a) {
      var nota = window.notaEst && zonaClau() === 'Tota l\'àrea' ? window.notaEst(a) : null;
      fila(dl, T.data, dataLlarga(a.data) + (nota ? ' · ' + nota.curta : ''));
      if (!a.base && a.mapa && a.mapa.data && a.mapa.data !== a.data) { fila(dl, '', dies11(T.antiga.replace('{a}', dataLlarga(a.data)).replace('{b}', dataLlarga(a.mapa.data)))); }
      if (clau === 'data' || clau === 'sup') { fila(dl, T.vis, parts('e-vis')); }
    }
    if (clau === 'gruix') { fila(dl, T.estacio, [txt('g-alt'), txt('g-info')].filter(Boolean).join(' · ')); }
    fila(dl, T.font, clau === 'gruix' ? T.xema : clau === 'viirs' ? T.viirs + ' · ' + window.credit.text('gibs', true) : T.s2 + ' · ' + window.credit.text('s2', true));
    fila(dl, T.calc, k[1].replace('{mdt}', mdt[lang] || mdt.ca));
    if (clau === 'habitual') { fila(dl, '', txt('avanc-s').replace(/\.\s*(Mira|Mira cómo|See how|Look at)[^.]*$/i, '.')); fila(dl, '', txt('avanc-r')); }
    c.appendChild(dl);
    var nav = el('p', 'or-enl');
    (ENL[clau] || []).forEach(function (e) {
      var l = el('a', null, T.l[e[0]] + ' →'); l.href = pre + e[1]; nav.appendChild(l);
    });
    c.appendChild(nav);
    return c;
  }

  var dlg = null, darrer = null;
  function obre(clau, cont, boto) {
    darrer = boto || (cont.querySelector && cont.querySelector('.or-b-dins')) || cont;
    // Si el número encara compta (animació d'entrada, comu.js), s'espera que s'aturi: el full diu el valor final
    var estable = new Promise(function (fet) {
      var abans = valor(clau, cont), t0 = Date.now();
      (function mira() {
        setTimeout(function () { var ara = valor(clau, cont); if (ara === abans || Date.now() - t0 > 1400) { fet(); } else { abans = ara; mira(); } }, 160);
      })();
    });
    Promise.all([carregaActual().catch(function () { return null; }), estable]).then(function (r) {
      var a = r[0];
      var c = contingut(clau, cont, a);
      if (window.fullApp && window.fullApp.actiu()) { window.fullApp.obre(c, { titol: T.titol, classe: 'fa-full-origen' }); return; }
      if (!dlg) {
        dlg = el('dialog', 'or-dialeg');
        dlg.setAttribute('aria-label', T.titol);
        dlg.addEventListener('click', function (e) { if (e.target === dlg) { dlg.close(); } });   // clic fora
        dlg.addEventListener('close', function () { if (darrer && darrer.focus) { darrer.focus({ preventScroll: true }); } });
        document.body.appendChild(dlg);
      }
      dlg.textContent = '';
      var x = el('button', 'or-tanca'); x.type = 'button'; x.setAttribute('aria-label', T.tanca); x.innerHTML = '<span aria-hidden="true">×</span>';
      x.addEventListener('click', function () { dlg.close(); });
      dlg.appendChild(x); dlg.appendChild(c);
      if (dlg.showModal) { dlg.showModal(); } else { dlg.setAttribute('open', ''); }
    });
  }

  // Marca cada xifra: tota la targeta es pot tocar, amb una icona petita «i» a la cantonada
  function prepara(cont) {
    if (cont.dataset.origenFet) { return; }
    cont.dataset.origenFet = '1';
    var clau = cont.getAttribute('data-origen');
    if (cont.tagName === 'A') {     // targeta que ja és un enllaç (habitual): botó a part, al costat
      var b = el('button', 'or-b or-b-fora'); b.type = 'button'; b.innerHTML = SVG_I; b.title = T.boto; b.setAttribute('aria-label', T.boto);
      b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); obre(clau, b); });
      cont.parentNode.insertBefore(b, cont.nextSibling);
      return;
    }
    cont.classList.add('te-origen');
    cont.title = T.boto;
    // El botó de debò és la «i»: la targeta sencera no ho pot ser, perquè a dins hi ha altres enllaços (la confiança)
    // i un lector de pantalla no els trobaria. Tocar la targeta en qualsevol lloc també obre el full, com sempre.
    var i = el('button', 'or-b or-b-dins'), etq = cont.querySelector('.etiqueta'); i.type = 'button'; i.innerHTML = SVG_I;
    i.setAttribute('aria-label', T.boto); i.setAttribute('aria-haspopup', 'dialog');
    if (etq) { if (!etq.id) { etq.id = 'or-et-' + clau; } i.setAttribute('aria-describedby', etq.id); }
    i.addEventListener('click', function (e) { e.stopPropagation(); obre(clau, cont, i); });
    cont.appendChild(i);
    cont.addEventListener('click', function (e) {
      if (e.target.closest('a, button, select, input')) { return; }   // la píndola de confiança i altres enllaços continuen anant on van
      obre(clau, cont);
    });
  }
  var CSS = [
    '.te-origen{position:relative;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:border-color .15s,box-shadow .15s}',
    '.te-origen:hover{border-color:color-mix(in srgb,var(--neu) 45%,var(--targeta-vora))}',
    '.te-origen:has(.or-b-dins:focus-visible){outline:2px solid var(--neu);outline-offset:2px}',
    '.te-origen:active{transform:scale(.99)}',
    '.or-b{position:absolute;top:8px;right:8px;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;color:var(--suau);opacity:.75;pointer-events:none}',
    '.or-b svg{width:18px;height:18px}',
    'button.or-b-dins{width:24px;height:24px;padding:0;border:0;border-radius:50%;background:none;cursor:pointer;pointer-events:auto}',
    'button.or-b-dins::after{content:"";position:absolute;inset:-8px -8px -12px -12px}',
    '.te-origen:hover .or-b{color:var(--neu);opacity:1}',
    '.estat .te-origen .etiqueta{padding-right:22px}',
    '.avanc-emb{position:relative}',
    '@media (min-width:701px){.avanc-emb .avanc-clima{padding-right:54px}}',
    'button.or-b-fora{pointer-events:auto;top:6px;right:8px;width:34px;height:34px;border:0;border-radius:50%;background:none;color:var(--suau);cursor:pointer}',
    'button.or-b-fora:hover,button.or-b-fora:focus-visible{background:color-mix(in srgb,var(--neu) 12%,transparent);color:var(--neu)}',
    'button.or-b-fora svg{width:18px;height:18px}',
    '.or-dialeg{width:min(560px,calc(100vw - 32px));max-height:calc(100dvh - 48px);padding:22px 24px 18px;border:1px solid var(--targeta-vora);border-radius:16px;background:var(--fons);color:var(--text);box-shadow:0 24px 60px rgba(0,0,0,.35);overflow:auto}',
    '.or-dialeg::backdrop{background:rgba(8,14,26,.55)}',
    '.or-tanca{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:50%;background:transparent;color:var(--suau);font-size:1.6rem;line-height:1;cursor:pointer}',
    '.or-tanca:hover,.or-tanca:focus-visible{background:color-mix(in srgb,var(--neu) 12%,transparent);color:var(--text)}',
    '.or-full .or-tit{margin:0 40px 10px 0;font-size:1.05rem}',
    '.or-xifra{margin:0 0 12px}',
    '.or-xifra .or-et{display:block;font-size:.85rem;color:var(--suau)}',
    '.or-xifra b{display:block;font-size:1.25rem;line-height:1.3;color:var(--xifra)}',
    '.or-xifra .or-det{display:block;margin-top:2px;font-size:.88rem;line-height:1.4;color:var(--suau);text-align:justify;-webkit-hyphens:auto;hyphens:auto}',
    '.or-img{margin:0 0 12px}',
    '.or-img img{display:block;width:100%;height:auto;aspect-ratio:1200/508;object-fit:cover;border-radius:10px;background:#0b1424}',
    '.or-img figcaption{margin-top:6px;font-size:.78rem;line-height:1.4;color:var(--suau)}',
    '.or-img figcaption b{display:block;color:var(--text);font-weight:600}',
    '.or-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 14px;margin:0 0 12px;font-size:.9rem;line-height:1.45}',
    '.or-dl dt{color:var(--suau);font-weight:600}',
    '.or-dl dd{margin:0}',
    '.or-dl dt:empty{display:none}.or-dl dt:empty+dd{grid-column:1/-1;font-size:.82rem;color:var(--suau)}',
    '.or-enl{display:flex;flex-wrap:wrap;gap:6px 16px;margin:0;font-size:.9rem}',
    '@media (max-width:700px){.or-dl{grid-template-columns:1fr;gap:2px}.or-dl dd{margin-bottom:8px}.or-b{top:6px;right:6px}.estat .te-origen .etiqueta{padding-right:20px}.or-enl a{padding:6px 0}}',
    '@media (prefers-reduced-motion:reduce){.te-origen:active{transform:none}}'
  ].join('');
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  function inicia() { Array.prototype.forEach.call(document.querySelectorAll('[data-origen]'), prepara); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inicia); } else { inicia(); }
  window.origenXifra = { obre: obre, prepara: inicia };
})();
