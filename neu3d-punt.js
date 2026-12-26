// Toca qualsevol punt de la vista 3D (neu3d.html): altitud, orientació, neu i gruix estimat amb el marge. Es carrega amb el primer toc.
// Una sola veritat: l'altitud, l'orientació i la neu són les de la fitxa del punt dels mapes 2D (Punt.info, punt.js), i el gruix,
// el del píxel que pinta el mapa «Gruix de neu» (Gruix.imatge().punt, gruix.js). Aquí no es calcula res: només s'escriu.
// El pendent no hi surt expressament: al costat del gruix, un número petit es podria llegir com «per aquí es pot passar».
const BPA = 'https://bpa.icgc.cat/', GEO = 'https://www.icgc.cat/ca/Eines-i-visors/Visors/Visualitzadors-Geoindex/Geoindex-Allaus';
const TXT = {
  ca: { cara: { N: 'Cara nord', NE: 'Cara nord-est', E: 'Cara est', SE: 'Cara sud-est', S: 'Cara sud', SO: 'Cara sud-oest', O: 'Cara oest', NO: 'Cara nord-oest' }, pla: 'Terreny pla', senseAlt: 'Sense altitud', punt: 'Punt del mapa',
    neu: 'El satèl·lit hi veu', estat: { neu: 'Neu', clapes: 'Clapes', sense: 'Sense neu', nuvol: 'No es veu: núvol', nuvolFora: 'No es veu: núvol o fora de la imatge', passada: 'La imatge no hi arriba', falla: 'Ara no es pot llegir' }, fora: 'Fora de l\'àrea que analitzem', mira: 'Mirant la neu…', setm: 'mapa setmanal',
    gruix: 'Gruix estimat', betaT: 'Estimació amb un error gran, no una mesura. Mira com es calcula.', calcula: 'Calculant…', cap: 'Sense neu o quasi gens', m5: 'Menys de 5\u00a0cm', m10: 'Menys de 10\u00a0cm', uns: 'Uns {x}\u00a0cm',
    entre: 'de {a} a {b}\u00a0cm', setmanals: 'Mapes setmanals de les dues dates.', margeQue: 'Sota el gruix, on cauen 8 de cada 10 casos.',
    marge: 'En llocs així, 8 de cada 10 vegades n\'hi ha entre {a} i {b}\u00a0cm.', mot: { 2: 'Entre 2.300 i 2.700\u00a0m hi ha carenes on el vent s\'emporta la neu: allà el mapa en posa de més.', 3: 'Cap estació no és en un pendent tan dret: aquí no s\'ha pogut comprovar.', 4: 'Dins del bosc dens no hi ha cap estació: aquí no s\'ha pogut comprovar.', 5: 'Per sobre de 2.700\u00a0m no hi ha cap estació per comprovar-ho.', 6: 'Per sota de 1.400\u00a0m no s\'ha comprovat.' }, nou: 'És el que hi ha nevat després de la imatge del {d}.', nouP: 'És neu nova: el satèl·lit no n\'hi veia.',
    falla: 'Ara no es pot calcular', no: 'Aquí no es calcula', no2021: 'Només des del novembre del 2021',
    vist: 'Vist per última vegada el {d}: {e}.', vistE: { neu: 'amb neu', clapes: 'amb clapes', sense: 'sense neu' }, bosc: 'Bosc dens: sota els arbres hi pot haver neu que des de dalt no es veu.',
    peuG: 'El gruix és una estimació, no una mesura.', peu: 'Res d\'això diu si hi ha perill d\'allaus. Mira el', bpa: 'butlletí (BPA)', i: 'i el', geo: 'Geoíndex Allaus', peuR: 'Res d\'això diu si hi ha perill d\'allaus:', obre: 'Obre el punt a «A la muntanya»', mun: 'muntanya.html', com: 'com-funciona.html', ko: 'Ara no es poden llegir les dades d\'aquest punt.' },
  es: { cara: { N: 'Cara norte', NE: 'Cara nordeste', E: 'Cara este', SE: 'Cara sudeste', S: 'Cara sur', SO: 'Cara suroeste', O: 'Cara oeste', NO: 'Cara noroeste' }, pla: 'Terreno llano', senseAlt: 'Sin altitud', punt: 'Punto del mapa',
    neu: 'El satélite ve', estat: { neu: 'Nieve', clapes: 'Manchas', sense: 'Sin nieve', nuvol: 'No se ve: nube', nuvolFora: 'No se ve: nube o fuera de la imagen', passada: 'La imagen no llega', falla: 'Ahora no se puede leer' }, fora: 'Fuera del área que analizamos', mira: 'Mirando la nieve…', setm: 'mapa semanal',
    gruix: 'Espesor estimado', betaT: 'Estimación con un error grande, no una medida. Mira cómo se calcula.', calcula: 'Calculando…', cap: 'Sin nieve o casi nada', m5: 'Menos de 5\u00a0cm', m10: 'Menos de 10\u00a0cm', uns: 'Unos {x}\u00a0cm',
    entre: 'de {a} a {b}\u00a0cm', setmanals: 'Mapas semanales de las dos fechas.', margeQue: 'Bajo el espesor, donde caen 8 de cada 10 casos.',
    marge: 'En lugares así, 8 de cada 10 veces hay entre {a} y {b}\u00a0cm.', mot: { 2: 'Entre 2.300 y 2.700\u00a0m hay crestas donde el viento se lleva la nieve: allí el mapa pone de más.', 3: 'Ninguna estación está en una pendiente tan fuerte: aquí no se ha podido comprobar.', 4: 'Dentro del bosque denso no hay ninguna estación: aquí no se ha podido comprobar.', 5: 'Por encima de 2.700\u00a0m no hay ninguna estación para comprobarlo.', 6: 'Por debajo de 1.400\u00a0m no se ha comprobado.' }, nou: 'Es lo que ha nevado después de la imagen del {d}.', nouP: 'Es nieve nueva: el satélite no la veía.',
    falla: 'Ahora no se puede calcular', no: 'Aquí no se calcula', no2021: 'Solo desde noviembre de 2021',
    vist: 'Visto por última vez el {d}: {e}.', vistE: { neu: 'con nieve', clapes: 'con manchas', sense: 'sin nieve' }, bosc: 'Bosque denso: bajo los árboles puede haber nieve que desde arriba no se ve.',
    peuG: 'El espesor es una estimación, no una medida.', peu: 'Nada de esto dice si hay peligro de aludes. Mira el', bpa: 'boletín (BPA)', i: 'y el', geo: 'Geoíndex Allaus', peuR: 'Nada de esto dice si hay peligro de aludes:', obre: 'Abre el punto en «En la montaña»', mun: 'es/muntanya.html', com: 'es/com-funciona.html', ko: 'Ahora no se pueden leer los datos de este punto.' },
  en: { cara: { N: 'North face', NE: 'North-east face', E: 'East face', SE: 'South-east face', S: 'South face', SO: 'South-west face', O: 'West face', NO: 'North-west face' }, pla: 'Flat ground', senseAlt: 'No altitude', punt: 'Point on the map',
    neu: 'The satellite sees', estat: { neu: 'Snow', clapes: 'Patches', sense: 'No snow', nuvol: 'Not visible: cloud', nuvolFora: 'Not visible: cloud or outside the image', passada: 'Outside the image', falla: 'Cannot be read right now' }, fora: 'Outside the area we analyse', mira: 'Checking the snow…', setm: 'weekly map',
    gruix: 'Estimated depth', betaT: 'An estimate with a large error, not a measurement. See how it is calculated.', calcula: 'Calculating…', cap: 'No snow or hardly any', m5: 'Less than 5\u00a0cm', m10: 'Less than 10\u00a0cm', uns: 'About {x}\u00a0cm',
    entre: '{a} to {b}\u00a0cm', setmanals: 'Weekly maps of both dates.', margeQue: 'Below the depth, the range that holds 8 cases out of 10.',
    marge: 'In places like this, 8 times out of 10 there is between {a} and {b}\u00a0cm.', mot: { 2: 'Between 2,300 and 2,700\u00a0m there are ridges where the wind strips the snow: there the map shows too much.', 3: 'No station stands on a slope this steep: it could not be checked here.', 4: 'There is no station inside dense forest: it could not be checked here.', 5: 'Above 2,700\u00a0m there is no station to check it against.', 6: 'Below 1,400\u00a0m it has not been checked.' }, nou: 'This is what has fallen since the image of {d}.', nouP: 'This is new snow: the satellite did not see any.',
    falla: 'Cannot be calculated right now', no: 'Not calculated here', no2021: 'Only since November 2021',
    vist: 'Last seen on {d}: {e}.', vistE: { neu: 'with snow', clapes: 'with patches', sense: 'no snow' }, bosc: 'Dense forest: there may be snow under the trees that cannot be seen from above.',
    peuG: 'Depth is an estimate, not a measurement.', peu: 'None of this tells you whether there is avalanche danger. Check the', bpa: 'bulletin (BPA)', i: 'and the', geo: 'Geoíndex Allaus', peuR: 'None of this tells you whether there is avalanche danger:', obre: 'Open the point in “In the mountains”', mun: 'en/muntanya.html', com: 'en/com-funciona.html', ko: 'The data for this point cannot be read right now.' }
};
const posa = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m)).replace(/\.\.$/, '.');   // «…del 15 des.» ja porta el punt

// La fila del gruix, igual per a un punt i per a un cim. v: {g, vist, nou, data, p10, p90, mot (per què és menys fiable, com a gruix.js)}, 'pendent', 'falla', 'no' o 'no2021'
// neu: el que el satèl·lit hi veu aquell dia. El gruix d'un dia passat es retalla amb el mapa setmanal d'abans, i no el pot contradir
export function filaGruix(v, c, passat, neu) {
  const veu = neu === 'neu' || neu === 'clapes';
  const T = TXT[c.LANG] || TXT.ca, nom = T.gruix + ' <a class="beta" href="' + T.com + '#gruix-estimat" title="' + T.betaT + '">BETA</a>';
  if (!v || typeof v === 'string') { return { nom, val: '<span class="n3-cim-calc">' + (v === 'pendent' ? T.calcula : v === 'falla' ? T.falla : v === 'no2021' ? T.no2021 : T.no) + '</span>', nota: '' }; }
  if (v.g < (v.pagina ? 5 : 1e-9)) { return { nom, val: v.vist || veu ? T.m5 : T.cap, nota: '' }; }
  // El mateix arrodoniment que la fitxa del punt dels mapes 2D (rodo, gruix.js)
  const val = v.g < 10 && !v.pagina ? T.m10 : posa(T.uns, { x: c.nfL(Math.round(v.g / 5) * 5) });
  if (v.nou) { return { nom, val, nota: passat ? (veu ? '' : T.nouP) : posa(T.nou, { d: c.dataL(v.data) }) }; }
  return { nom, val, nota: posa(T.marge, { a: c.nfL(v.p10), b: c.nfL(v.p90) }) + (T.mot[v.mot] ? ' ' + T.mot[v.mot] : '') };
}
export const peuAllaus = (c, allaus, ambGruix) => {
  const T = TXT[c.LANG] || TXT.ca, a = (u, t) => '<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>';
  return '<p class="n3-cim-peu">' + (ambGruix ? '<span>' + T.peuG + '</span> ' : '') + (allaus ? '<span>' + T.peuR + '</span> ' + allaus + '.' : '<span>' + T.peu + '</span> ' + a(BPA, T.bpa) + ' <span>' + T.i + '</span> ' + a(GEO, T.geo) + '.') + '</p>';
};

// c: el que cal de neu3d.js (ml, mapa, E, LANG, reduit, json, demanaPerfil, calculaGruix, tanca, ambFull, desaURL, tx, dataL, nfL, escH, dates)
export function creaPunt(c) {
  const { ml, mapa, E, LANG } = c, T = TXT[LANG] || TXT.ca;
  let torn = 0, pop = null, marca = null, codi = null, regions = null;
  // punt.js es baixa amb el primer toc
  const carregaPunt = () => codi || (codi = window.Punt ? Promise.resolve() : new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'punt.js?v=38'; s.onload = ok; s.onerror = ko; document.head.append(s);
  }).catch((e) => { codi = null; throw e; }));
  // Les altres regions (Andorra, Aragó, Catalunya Nord i Arieja), com als mapes 2D (comu.js, neuRegions): només si el punt no és al Pirineu català
  const carregaRegions = () => regions || (regions = c.json('dades/regions.geojson').then((gj) => Promise.all(gj.features.filter((f) => f.properties.neu).map((f) => {
    const r = f.properties;
    return fetch(r.href + 'dades/actual.json').then((x) => { if (!x.ok) { throw new Error(x.status); } return x.text(); })
      .then((t) => ({ nom: r.nom, href: r.href, frase: r.frase, allaus: r.allaus, geometry: f.geometry, actual: JSON.parse(t.replace(/"dades\//g, '"' + r.href + 'dades/')) })).catch(() => null);
  }))).then((l) => { window.regionsNeu = l.filter(Boolean); }).catch(() => { regions = null; }));
  async function llegeix(lat, lon) {
    await carregaPunt();
    let o = await window.Punt.info(lat, lon);
    if (!o.zona && !o.regio) { await carregaRegions(); if (window.regionsNeu && window.regionsNeu.length) { o = await window.Punt.info(lat, lon); } }
    return o;
  }

  // On no es veia el terreny el mapa no hi posa cap color: només ho diu aquest text. En un mapa setmanal, o si a la regió la imatge pot
  // no arribar-hi, no se sap si era un núvol
  const estat = (f) => (f.neu === 'pendent' ? '<span class="n3-cim-calc">…</span>' : f.neu && T.estat[f.neu] ? '<i class="n3-cim-estat e-' + f.neu + '"></i>' + T.estat[f.neu === 'nuvol' && (f.dia || f.potserFora) ? 'nuvolFora' : f.neu] : T.fora);
  // Quan es comparen dues dates, una columna per a cada una: es llegeixen de costat, com al mapa
  function taula(files) {
    const g = files.map((f) => (f.gruix === undefined ? null : filaGruix(f.gruix, c, true, f.neu))), ambMarge = files.map((f) => f.gruix && f.gruix.g && !f.gruix.nou);
    const marge = (f, k) => (ambMarge[k] ? '<small class="n3-punt-marge">' + posa(T.entre, { a: c.nfL(f.gruix.p10), b: c.nfL(f.gruix.p90) }) + '</small>' : g[k].nota ? '<small>' + g[k].nota + '</small>' : '');
    return '<table class="n3-punt-taula"><thead><tr><td></td>' + files.map((f) => '<th scope="col">' + f.cap + '</th>').join('') + '</tr></thead><tbody>' +
      '<tr><th scope="row">' + T.neu + '</th>' + files.map((f) => '<td><span class="n3-punt-est">' + estat(f) + '</span></td>').join('') + '</tr>' +
      (g[0] && g[1] ? '<tr><th scope="row">' + g[0].nom + '</th>' + files.map((f, k) => '<td>' + g[k].val + marge(f, k) + '</td>').join('') + '</tr>' : '') + '</tbody></table>' +
      '<small class="n3-cim-data">' + T.setmanals + (ambMarge.some(Boolean) ? ' ' + T.margeQue : '') + '</small>';
  }
  function html(o, files) {
    const lloc = o.zona || (o.regio && o.regio.nom), cara = o.alt == null ? '' : o.pend == null ? '' : o.or ? T.cara[o.or] : T.pla;
    let h = '<div class="n3-cim-cap"><b class="n3-cim-nom n3-punt-alt">' + (o.alt != null ? c.nfL(o.alt) + '\u00a0m' : T.senseAlt) + '</b>' + (cara ? '<span class="n3-punt-cara">' + cara + '</span>' : '') + '</div>' +
      (lloc ? '<small class="n3-cim-data n3-punt-lloc">' + c.escH(c.tx(lloc)) + '</small>' : '');
    const dins = o.zona || o.regio, dues = files.length === 2; let ambGruix = false;
    if (dues) { h += taula(files); ambGruix = files.some((f) => f.gruix !== undefined && f.gruix !== 'no'); const m = files.map((f) => f.gruix).find((v) => v && v.g && !v.nou && T.mot[v.mot]); if (m) { h += '<small class="n3-cim-data">' + T.mot[m.mot] + '</small>'; } }
    files.forEach((f) => {
      if (dues) { return; }
      const fg = f.gruix === undefined ? null : filaGruix(f.gruix, c, !!f.dia, f.neu), nom = [];
      ambGruix = ambGruix || (fg && f.gruix !== 'no');
      nom.push('<div><dt>' + (f.neu == null ? T.estat.neu : T.neu) + '</dt><dd>' + estat(f) + '</dd></div>');
      if (fg) { nom.push('<div><dt>' + fg.nom + '</dt><dd>' + fg.val + '</dd></div>'); }
      h += (f.cap ? '<b class="n3-punt-dia">' + f.cap + '</b>' : '') + '<dl class="n3-cim-files">' + nom.join('') + '</dl>' + (fg && fg.nota ? '<small class="n3-cim-data">' + fg.nota + '</small>' : '');
    });
    if (files.length === 1 && !files[0].cap && dins && o.data) { h += '<small class="n3-cim-data">' + (window.quanImatge && !window.quanImatge(o.data).avui ? c.ult + ' · ' : '') + 'Sentinel-2, ' + c.dataL(o.data) + '</small>'; }
    if (files.some((f) => !f.dia)) {
      if (o.vist) { h += '<small class="n3-cim-data">' + posa(T.vist, { d: c.dataL(o.vist.data), e: T.vistE[o.vist.neu] }) + '</small>'; }
      if (o.bosc) { h += '<small class="n3-cim-data">' + T.bosc + '</small>'; }
    }
    if (dins) { h += peuAllaus(c, o.regio && o.regio.allaus, ambGruix); }
    h += o.regio ? '<a class="n3-cim-enl n3-cim-enl-sec" href="' + (LANG === 'ca' ? '' : LANG + '/') + o.regio.href + '">' + c.tx(o.regio.frase) + ' →</a>'
      : o.zona ? '<a class="n3-cim-enl n3-cim-enl-sec" href="' + T.mun + '#punt=' + o.lat.toFixed(4) + ',' + o.lon.toFixed(4) + '">' + T.obre + ' →</a>' : '';
    return h;
  }

  function tanca() {
    torn++;
    if (pop) { const p = pop; pop = null; p.remove(); }
    if (marca) { marca.remove(); marca = null; }
  }
  // La fitxa creix quan arriben les dades: es torna a col·locar cada cop i, quan ja hi són totes, si queda tallada
  // el mapa es mou el que cal perquè es vegi sencera
  function encaixa(meu, ultima) {
    if (!pop) { return; }
    pop.setOffset(14);
    if (ultima) {
      requestAnimationFrame(() => mou(meu, 0));
      // Si el relleu fi arriba més tard, la marca hi puja sola però la fitxa no: es torna a posar al seu lloc
      mapa.once('idle', () => { if (pop && meu === torn) { pop.setOffset(14); } });
    }
  }
  // El relleu fa que el punt no caigui just on es demana: després del moviment es corregeix, com a molt dos cops
  function mou(meu, cop) {
    if (!pop || meu !== torn || mapa.isMoving()) { return; }
    pop.setOffset(14);
    if (cop > 2) { return; }
    // On ha d'anar el punt perquè la fitxa hi càpiga sencera, a sobre o a sota (el que mogui menys el mapa), sense tapar
    // els botons de zoom i de pantalla completa. MapLibre la posa a sota quan a sobre no hi cap
    const m = mapa.getContainer().getBoundingClientRect(), f = pop.getElement().getBoundingClientRect(), p = marca.getElement().getBoundingClientRect(),
      x = p.left + p.width / 2 - m.left, y = p.top + p.height / 2 - m.top, sobre = Math.max(y, f.height + 34), sota = Math.min(y, m.height - f.height - 34),
      ty = f.height + 42 > m.height ? y : sobre - y <= y - sota ? sobre : sota, dalt = ty === sobre ? ty - f.height - 24 : ty + 14,
      b = mapa.getContainer().querySelector('.maplibregl-ctrl-top-right'), r = b && b.getBoundingClientRect(), lim = r && r.width ? r.left - m.left - 8 : m.width,
      dreta = x > m.width - f.width / 2 ? x : Math.max(x + f.width / 2, f.width), tx = r && dalt < r.bottom - m.top && dreta > lim ? lim - f.width / 2 : x;
    if (Math.max(Math.abs(ty - y), Math.abs(tx - x)) <= (cop ? 6 : 1)) { return; }
    mapa.once('moveend', () => { mapa.once('render', () => requestAnimationFrame(() => mou(meu, cop + 1))); mapa.triggerRepaint(); });
    const opc = { duration: c.reduit ? 0 : cop ? 150 : 300 };
    if (cop) { mapa.panBy([x - tx, y - ty], opc); } else { mapa.easeTo({ center: pop.getLngLat(), offset: [tx - m.width / 2, ty - m.height / 2], ...opc }); }
  }
  async function obre(ll) {
    c.tanca(); tanca();
    const meu = torn, lat = ll.lat, lon = ll.lng, el = document.createElement('div'); el.className = 'n3-cim n3-punt'; el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<span class="n3-cim-calc">' + T.mira + '</span>';
    const pin = document.createElement('i'); pin.className = 'n3-punt-marca';
    marca = new ml.Marker({ element: pin }).setLngLat(ll).addTo(mapa);
    const full = c.ambFull();
    if (full) {
      // En tancar el full (creu, lliscant o tirant enrere), fora la marca
      window.fullApp.obre(el, { titol: T.punt, classe: 'fa-full-cim', enTancar: () => { if (meu === torn) { tanca(); } c.desaURL(); } });
      if (!c.reduit) { mapa.easeTo({ center: ll, offset: [0, -mapa.getContainer().clientHeight * 0.18], duration: 650 }); }
    } else {
      pop = new ml.Popup({ className: 'n3-cam-pop n3-cim-pop n3-punt-pop', maxWidth: c.dates().length === 2 ? '340px' : '310px', offset: 14, focusAfterOpen: false }).setLngLat(ll).setDOMContent(el).addTo(mapa);
      pop.on('close', () => { if (meu === torn) { tanca(); } });
    }
    let o; try { o = await llegeix(lat, lon); } catch (e) { if (meu === torn) { el.innerHTML = '<p class="n3-cim-peu">' + T.ko + '</p>'; } return; }
    if (meu !== torn) { return; }
    // Les dates que es miren ara: l'última imatge, una setmana passada, o les dues de la comparació
    // El gruix es calcula al Pirineu català i a Andorra. Just a l'altra banda del límit el mapa encara en pinta una franja: si
    // en aquell punt n'hi ha, es diu el mateix valor; si no, la fila no surt
    const seu = !!(o.zona || (o.regio && o.regio.href === 'andorra/')), l = E.actual.mapa.limits, calcula = seu || (o.regio && lat > l[0][0] && lat < l[1][0] && lon > l[0][1] && lon < l[1][1]), files = c.dates().map((d) => ({ ...d, neu: d.dia ? 'pendent' : o.neu, potserFora: !!o.potserFora,
      cap: d.dia ? c.dataL(d.dia) + ' ' + d.dia.slice(0, 4) + (c.dates().length === 2 ? '' : ' <span>· ' + (d.imatge ? 'Sentinel-2' : T.setm) + '</span>') : '',
      gruix: !seu ? undefined : d.dia && d.dia < '2021-11-01' ? 'no2021' : 'pendent' }));
    const pinta = (ultima) => { if (meu === torn) { el.innerHTML = html(o, files); encaixa(meu, ultima); } };
    pinta();
    await Promise.all(files.map(async (f) => {
      if (f.dia) {
        try { const r = await c.demanaPerfil([{ lat, lon }], f.clau); f.neu = o.zona || o.regio ? r[0].neu : null; } catch (e) { f.neu = 'falla'; }
        pinta();
      }
      if (!calcula || f.gruix === 'no2021' || (f.dia && f.dia < '2021-11-01')) { return; }
      try { const r = await c.calculaGruix(f.dia || 'avui'); f.gruix = (await r.punt(lat, lon)) || (seu ? 'no' : undefined); } catch (e) { console.warn('gruix del punt', e); f.gruix = seu ? 'falla' : undefined; }
      pinta();
    }));
    pinta(true);
  }
  return { obre, tanca, get obert() { return !!marca; } };
}
