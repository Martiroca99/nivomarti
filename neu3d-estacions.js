// El gruix mesurat, amb números, sobre el relleu de la vista 3D (neu3d.html). El carrega neu3d.js quan el mapa ja és obert.
// Una sola veritat: les lectures són les del mapa de la portada (XemaMapa.carrega…, xema-mapa.js), amb els mateixos punts, colors i límits
// d'antiguitat. Aquí no es calcula res. D'un dia passat, el gruix del migdia de dades/gruix/dies/ (scripts/gruix_dies.py), com a gruix.js.
// Rodó, una estació en directe; quadrat, un punt amb una lectura al dia. Tot és una sola capa de símbols, com els noms dels cims: girar el
// mapa costa el mateix (un marcador HTML per estació s'hauria de recol·locar a cada fotograma).
const CAPA = 'estacions', DPR = 3, ALT_MIN = 1400, PRIMER = '2021-11-01';   // ALT_MIN i colorGruix, com a xema-mapa.js (prova_neu3d.js)
const DAVANT = ['pastuira', '66067402'];   // Pastuïra i Puigmal, que a la portada surten sempre
export const colorGruix = (g) => (g < 1 ? '#64748b' : g < 20 ? '#2563eb' : g < 50 ? '#1d4ed8' : g < 100 ? '#1e3a8a' : '#581c87');
const TXT = {
  ca: { ara: 'Gruix mesurat ara, en cm', dia: 'Gruix mesurat el {d}, en cm', diari: 'Una lectura al dia', toca: 'Toca un número per veure\'n la lectura.', tot: 'Mira tot el Pirineu', falten: 'Ara falten: {q}.', qui: ['estacions del Meteocat', 'estacions d\'Andorra', 'punts amb una lectura al dia'], carrega: 'S\'estan llegint les estacions…', ko: 'Ara no es poden llegir les estacions.', no2021: 'Gruix mesurat: només des del novembre del 2021.',
    gruix: 'Gruix mesurat', sense: 'Sense neu', c24: 'Canvi en 24\u00a0h', nova: 'Neu nova en 24\u00a0h', igual: 'Igual', vent: 'Vent', ratxa: 'ratxa', temp: 'Temperatura', glacat: 'Sense dada: anemòmetre possiblement glaçat',
    lectura: 'Lectura de les {h}', lecturaDia: 'Lectura del {d}', migdia: 'Gruix del migdia', vell: 'sense dades noves', min: 'fa {n}\u00a0min', h: 'fa {n}\u00a0h', dies: 'fa {n} dies', ma: 'Mesura feta a mà.', auto: 'Estació automàtica.',
    grafic: 'Xifra llegida del gràfic que publica l\'ICGC.', validada: 'Lectura validada.', brut: 'Lectura en brut, corregida amb les que el Meteocat ja ha validat: {b}\u00a0cm.', senseValidar: 'Dades sense validar.',
    recents: 'Sense dades recents', ultima: 'Última lectura', avaria: 'El Meteocat no n\'ha publicat cap lectura de gruix en les últimes 12 hores. Pot ser una avaria del sensor o de la transmissió.', fitxa: 'Historial i fiabilitat', web: 'Web del refugi',
    dirs: ['del nord', 'del nord-est', 'de l\'est', 'del sud-est', 'del sud', 'del sud-oest', 'de l\'oest', 'del nord-oest'] },
  es: { ara: 'Espesor medido ahora, en cm', dia: 'Espesor medido el {d}, en cm', diari: 'Una lectura al día', toca: 'Toca un número para ver la lectura.', tot: 'Ver todo el Pirineo', falten: 'Ahora faltan: {q}.', qui: ['estaciones del Meteocat', 'estaciones de Andorra', 'puntos con una lectura al día'], carrega: 'Leyendo las estaciones…', ko: 'Ahora no se pueden leer las estaciones.', no2021: 'Espesor medido: solo desde noviembre de 2021.',
    gruix: 'Espesor medido', sense: 'Sin nieve', c24: 'Cambio en 24\u00a0h', nova: 'Nieve nueva en 24\u00a0h', igual: 'Igual', vent: 'Viento', ratxa: 'racha', temp: 'Temperatura', glacat: 'Sin dato: anemómetro posiblemente helado',
    lectura: 'Lectura de las {h}', lecturaDia: 'Lectura del {d}', migdia: 'Espesor del mediodía', vell: 'sin datos nuevos', min: 'hace {n}\u00a0min', h: 'hace {n}\u00a0h', dies: 'hace {n} días', ma: 'Medida hecha a mano.', auto: 'Estación automática.',
    grafic: 'Cifra leída del gráfico que publica el ICGC.', validada: 'Lectura validada.', brut: 'Lectura en bruto, corregida con las que el Meteocat ya ha validado: {b}\u00a0cm.', senseValidar: 'Datos sin validar.',
    recents: 'Sin datos recientes', ultima: 'Última lectura', avaria: 'El Meteocat no ha publicado ninguna lectura de espesor en las últimas 12 horas. Puede ser una avería del sensor o de la transmisión.', fitxa: 'Historial y fiabilidad', web: 'Web del refugio',
    dirs: ['del norte', 'del nordeste', 'del este', 'del sudeste', 'del sur', 'del suroeste', 'del oeste', 'del noroeste'] },
  en: { ara: 'Depth measured now, in cm', dia: 'Depth measured on {d}, in cm', diari: 'One reading a day', toca: 'Tap a number to see its reading.', tot: 'See the whole range', falten: 'Missing right now: {q}.', qui: ['Meteocat stations', 'Andorran stations', 'points with one reading a day'], carrega: 'Reading the stations…', ko: 'The stations cannot be read right now.', no2021: 'Measured depth: only since November 2021.',
    gruix: 'Measured depth', sense: 'No snow', c24: '24\u00a0h change', nova: 'New snow in 24\u00a0h', igual: 'No change', vent: 'Wind', ratxa: 'gust', temp: 'Temperature', glacat: 'No data: anemometer possibly frozen',
    lectura: 'Reading at {h}', lecturaDia: 'Reading on {d}', migdia: 'Midday depth', vell: 'no new data', min: '{n}\u00a0min ago', h: '{n}\u00a0h ago', dies: '{n} days ago', ma: 'Measured by hand.', auto: 'Automatic station.',
    grafic: 'Figure read from the chart published by the ICGC.', validada: 'Validated reading.', brut: 'Raw reading, corrected with those Meteocat has already validated: {b}\u00a0cm.', senseValidar: 'Unvalidated data.',
    recents: 'No recent data', ultima: 'Last reading', avaria: 'Meteocat has not published any depth reading in the last 12 hours. The sensor or the transmission may have failed.', fitxa: 'History and reliability', web: 'Hut website',
    dirs: ['from the north', 'from the north-east', 'from the east', 'from the south-east', 'from the south', 'from the south-west', 'from the west', 'from the north-west'] }
};
const posa = (s, o) => (window.elsDies || String)(s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m)).replace(/\.\.$/, '.'));
const signe = (x, nf) => (x > 0 ? '+' + nf(x) : x < 0 ? '−' + nf(-x) : '0');
const font = (e) => (e.veina === 'icgc' ? 'icgc-info' : e.veina || (e.andorra ? 'smn' : 'xema'));
const temporada = (d) => Number(d.slice(0, 4)) - (Number(d.slice(5, 7)) < 8 ? 1 : 0);

// Les estacions d'un dia passat: [{codi, nom, alt, lat, lon, gruix, d24, nova24, dia}]. H: dades/gruix/dies/AAAA.json
export function estacionsDia(H, d) {
  const k = Math.round((Date.parse(d) - Date.parse(H.inici)) / 864e5);
  return Object.keys(H.est).map((c) => {
    const e = H.est[c], g = e.g[k]; if (k < 0 || g == null || e.z < ALT_MIN) { return null; }
    return { codi: c, nom: e.n, alt: e.z, lat: e.lat, lon: e.lon, andorra: c.length > 2, gruix: g, d24: e.c[k], nova24: e.p[k], dia: d };
  }).filter(Boolean);
}
// Quina passa davant quan dues es tapen: les de sempre, les en directe, les d'un cop al dia i, al final, les que no tenen lectura. A igualtat, la més alta
// (l'ordre de la llista). Només quatre graons: MapLibre fa una crida de dibuix per cada valor diferent, i amb un per estació girar el mapa costava més
export const grao = (e) => (DAVANT.includes(e.codi) ? 0 : e.senseDades ? 3 : e.veina || e.vell ? 2 : 1);
// El text del rètol: el gruix i, sense lectura recent, un guió (mai un zero)
export const text = (e, nf) => (e.senseDades || e.gruix == null ? '–' : nf(e.gruix));

// c: { ml, mapa, E, LANG, MOBIL, reduit, json, codiXema, dataL, nfL, escH, ambFull, desaURL, tanca, caixella, llegenda, amagat, tot }
export function creaEstacions(c) {
  const { mapa, E } = c, T = TXT[c.LANG] || TXT.ca, nf = c.nfL;
  let torn = 0, pop = null, llista = [], fonts = '', estat = 'carrega', mostrat = null;
  const ara = { t: 0, p: null, parts: [], falten: [] }, anys = {};
  const nf1 = (x) => (x < 0 ? '−' : '') + Math.abs(x).toLocaleString(c.LANG === 'en' ? 'en-GB' : c.LANG === 'es' ? 'es-ES' : 'ca-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const hora = (ms) => new Date(ms).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });
  const isoLocal = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const fa = (ms) => { const m = Math.round(ms / 6e4); return m < 60 ? posa(T.min, { n: Math.max(1, m) }) : m < 2880 ? posa(T.h, { n: Math.round(m / 60) }) : posa(T.dies, { n: Math.round(m / 1440) }); };

  // ---------- Dades ----------
  // Tres fonts, cadascuna pel seu compte: si una no respon, surten les altres
  function llegeixAra() {
    if (ara.p && Date.now() - ara.t < 9 * 6e4) { return ara.p; }
    ara.t = Date.now();
    const p = ara.p = c.codiXema().then(() => Promise.allSettled([window.XemaMapa.carrega(null), window.XemaMapa.carregaAndorra(null), window.XemaMapa.carregaVeines()])).then((r) => {
      // La que ha fallat es torna a demanar a la pròxima. Mentrestant, si n'hi havia, les seves últimes lectures: cadascuna porta la seva hora
      r.forEach((x, i) => { if (x.status === 'rejected') { console.warn('estacions 3D', x.reason); ara.t = 0; ara.parts[i] = (ara.parts[i] || []).filter((e) => Date.now() - e.t < (i < 2 ? 12 : 72) * 36e5); } else { ara.parts[i] = x.value; } });
      ara.falten = ara.parts.map((l, i) => (l.length || r[i].status === 'fulfilled' ? '' : T.qui[i])).filter(Boolean);
      const l = ara.parts.flat(); if (!l.length) { throw new Error('cap estació'); }
      return l;
    });
    p.catch(() => { if (ara.p === p) { ara.p = null; } });
    return p;
  }
  const llegeixDia = (d) => { const a = temporada(d); return (anys[a] || (anys[a] = c.json('dades/gruix/dies/' + a + '.json').catch((e) => { delete anys[a]; throw e; }))).then((H) => c.codiXema().catch(() => {}).then(() => estacionsDia(H, d))); };   // xema-mapa.js, només per l'enllaç a la pàgina de l'estació

  // ---------- Dibuix ----------
  // El número, blanc sobre el color del seu graó, amb una punta que toca el lloc de l'estació
  function icona(e) {
    const sense = e.senseDades, t = text(e, nf), color = sense ? '#64748b' : colorGruix(e.gruix), id = 'gx:' + [t, color, e.veina ? 'q' : 'r', e.vell || sense ? 'v' : ''].join('|');
    if (mapa.hasImage(id)) { return id; }
    const petit = sense || e.gruix < 1, cv = document.createElement('canvas'), cx = cv.getContext('2d'), fN = (petit ? 12 : 14.5) * DPR, h = (petit ? 18 : 23) * DPR, punta = 5 * DPR, v = 1.6 * DPR;
    const lletra = '700 ' + fN + 'px system-ui, sans-serif'; cx.font = lletra;
    const w = Math.ceil(Math.max(h, cx.measureText(t).width + (petit ? 11 : 13) * DPR)), r = e.veina ? 4 * DPR : h / 2, W = w + 2 * v, H = h + punta + 2 * v;
    cv.width = Math.ceil(W); cv.height = Math.ceil(H); cx.translate(v, v);
    if (e.vell || sense) { cx.globalAlpha = 0.72; }
    cx.beginPath(); cx.moveTo(r, 0); cx.arcTo(w, 0, w, h, r); cx.arcTo(w, h, 0, h, r); cx.lineTo(w / 2 + punta, h); cx.lineTo(w / 2, h + punta); cx.lineTo(w / 2 - punta, h); cx.arcTo(0, h, 0, 0, r); cx.arcTo(0, 0, w, 0, r); cx.closePath();
    cx.fillStyle = color; cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 1.6 * DPR; cx.lineJoin = 'round'; cx.stroke();
    cx.fillStyle = '#fff'; cx.font = lletra; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(t, w / 2, h / 2 + 0.7 * DPR);
    mapa.addImage(id, cx.getImageData(0, 0, cv.width, cv.height), { pixelRatio: DPR });
    return id;
  }
  function pinta() {
    const data = { type: 'FeatureCollection', features: llista.map((e, i) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [e.lon, e.lat] }, properties: { i, icona: icona(e), ord: grao(e) } })) };
    // Els crèdits del mapa citen només les fonts que hi surten: si canvien, la capa es refà
    const ks = [...new Set(llista.map(font))].sort(), nova = ks.length ? window.credit(...ks) : '';
    if (nova !== fonts && mapa.getSource(CAPA)) { mapa.removeLayer(CAPA); mapa.removeSource(CAPA); }
    fonts = nova;
    if (mapa.getSource(CAPA)) { mapa.getSource(CAPA).setData(data); return; }
    mapa.addSource(CAPA, { type: 'geojson', data, attribution: fonts, maxzoom: 9 });   // poques peces grans (7 m de precisió): cada peça és una crida de dibuix a cada fotograma
    // A sobre de tot: MapLibre col·loca primer la capa de dalt, i on un número i el nom d'un cim xoquen es queda el número
    mapa.addLayer({ id: CAPA, type: 'symbol', source: CAPA, layout: { 'icon-image': ['get', 'icona'], 'icon-anchor': 'bottom', 'icon-padding': 2, 'icon-allow-overlap': false, 'symbol-sort-key': ['get', 'ord'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 8, c.MOBIL ? 0.8 : 0.86, 12, 1] } });
  }
  function visible(si) { if (mapa.getLayer(CAPA)) { mapa.setLayoutProperty(CAPA, 'visibility', si ? 'visible' : 'none'); } }
  function llegenda() {
    const el = c.llegenda, si = c.caixella.checked && !c.amagat(); el.hidden = !si; if (!si) { return; }
    const passat = E.clau !== 'avui', q = (cls, t) => '<span class="n3-est-mostra' + cls + '" aria-hidden="true">' + t + '</span>';
    el.innerHTML = estat === 'fet' ? '<span>' + q('', '42') + (passat ? posa(T.dia, { d: c.dataL(E.clau) + ' ' + E.clau.slice(0, 4) }) : T.ara) + '</span>' + (llista.some((e) => e.veina) ? '<span>' + q(' n3-est-quadrat', '42') + T.diari + '</span>' : '') + (!passat && ara.falten.length ? '<span>' + posa(T.falten, { q: ara.falten.join(', ') }) + '</span>' : '') + '<span>' + T.toca + '</span><button type="button" class="n3-est-tot">' + T.tot + '</button>'
      : '<span>' + (estat === 'no2021' ? T.no2021 : estat === 'ko' ? T.ko : T.carrega) + '</span>';
  }

  // Posa els números del dia que es mira. Es crida cada cop que canvia el dia, la comparació o la casella
  async function posaDia() {
    const jo = ++torn, dia = E.clau;
    if (!c.caixella.checked || c.amagat()) { visible(false); tanca(); llegenda(); mostrat = null; return; }   // amb dues dates alhora, un número no seria de cap de les dues
    if (dia !== mostrat) { visible(false); tanca(); }   // mai el gruix d'un dia sobre la neu d'un altre
    if (dia !== 'avui' && dia < PRIMER) { estat = 'no2021'; llista = []; llegenda(); return; }
    if (dia !== mostrat) { estat = 'carrega'; llegenda(); }
    let l; try { l = await (dia === 'avui' ? llegeixAra() : llegeixDia(dia)); } catch (e) { console.warn('estacions 3D', e); l = null; }
    if (jo !== torn) { return; }
    // Una lectura nova que falla no esborra els números que ja hi ha: cadascun porta la seva hora
    if (l && l.length) { llista = l.slice().sort((a, b) => grao(a) - grao(b) || b.alt - a.alt); estat = 'fet'; mostrat = dia; pinta(); visible(true); } else if (dia !== mostrat) { estat = 'ko'; llista = []; }
    llegenda();
  }

  // ---------- Fitxa ----------
  const fila = (nom, val, nota) => '<div><dt>' + nom + '</dt><dd>' + val + (nota ? '<small class="n3-cim-calc">' + nota + '</small>' : '') + '</dd></div>';
  function html(e) {
    let h = '<div class="n3-cim-cap"><b class="n3-cim-nom" translate="no">' + c.escH(e.nom) + '</b><span class="n3-cim-alt">' + nf(e.alt) + '\u00a0m</span></div>', files = '';
    const quan = e.senseDades ? '' : e.dia ? T.migdia + ', ' + c.dataL(e.dia) + ' ' + e.dia.slice(0, 4)
      : (e.veina ? posa(T.lecturaDia, { d: c.dataL(isoLocal(e.t)) }) + (e.veina === 'fam' ? '' : ', ' + hora(e.t)) : posa(T.lectura, { h: hora(e.t) })) + ' · ' + fa(Date.now() - e.t) + (e.vell ? ' · ' + T.vell : '');
    if (e.senseDades) {
      h += '<b class="n3-est-res">' + T.recents + '</b>';
      if (e.darrera) { files += fila(T.ultima, (e.darrera.v >= 1 ? nf(e.darrera.v) + '\u00a0cm' : T.sense), c.dataL(isoLocal(e.darrera.t)) + ', ' + hora(e.darrera.t)); }
    } else {
      h += '<div class="n3-cim-xifra"><strong>' + nf(e.gruix) + '\u00a0cm</strong><span><b>' + (e.gruix >= 1 ? T.gruix : T.sense) + '</b><small>' + quan + '</small></span></div>';
      if (e.dia && e.nova24 != null) { files += fila(T.nova, nf(e.nova24) + '\u00a0cm'); }
      if (e.d24 != null) { files += fila(T.c24, e.d24 === 0 ? T.igual : signe(e.d24, nf) + '\u00a0cm'); }
      if (e.glacat) { files += fila(T.vent, '<span class="n3-cim-calc">' + T.glacat + '</span>'); } else if (e.vent != null) { files += fila(T.vent, nf(e.vent) + '\u00a0km/h', (e.dir != null && e.vent >= 5 ? T.dirs[Math.round(e.dir / 45) % 8] : '') + (e.ratxa > e.vent ? (e.dir != null && e.vent >= 5 ? ', ' : '') + T.ratxa + ' ' + nf(e.ratxa) + '\u00a0km/h' : '')); }
      if (e.temp != null) { files += fila(T.temp, nf1(e.temp) + '\u00a0°C'); }
    }
    if (files) { h += '<dl class="n3-cim-files n3-est-files">' + files + '</dl>'; }
    const nota = e.senseDades ? T.avaria : e.dia ? '' : e.veina ? (e.manual ? T.ma : T.auto) + ' ' + (e.veina === 'icgc' ? T.grafic : T.senseValidar) : e.valid ? T.validada : e.b ? posa(T.brut, { b: signe(-e.b, nf) }) : T.senseValidar;
    h += '<p class="n3-cim-peu">' + (nota ? '<span>' + nota + '</span> ' : '') + window.credit(font(e)) + '.</p>';
    const u = window.XemaMapa && window.XemaMapa.fitxa(e.codi), web = /^https:\/\//.test(e.web || '') && e.web;
    return h + (u ? '<a class="n3-cim-enl n3-cim-enl-sec" href="' + u + '">' + T.fitxa + ' →</a>' : web ? '<a class="n3-cim-enl n3-cim-enl-sec" href="' + c.escH(web) + '" target="_blank" rel="noopener">' + T.web + ' ↗</a>' : '');
  }
  function tanca() { if (pop) { const p = pop; pop = null; p.remove(); } }
  function obre(e) {
    c.tanca(); tanca();
    const el = document.createElement('div'); el.className = 'n3-cim n3-est'; el.innerHTML = html(e);
    if (c.ambFull()) {
      window.fullApp.obre(el, { titol: e.nom, classe: 'fa-full-cim', enTancar: c.desaURL });
      if (!c.reduit) { mapa.easeTo({ center: [e.lon, e.lat], offset: [0, -mapa.getContainer().clientHeight * 0.18], duration: 650 }); }
      return;
    }
    pop = new c.ml.Popup({ className: 'n3-cam-pop n3-cim-pop', maxWidth: '300px', offset: 30, focusAfterOpen: false }).setLngLat([e.lon, e.lat]).setDOMContent(el).addTo(mapa);
  }
  // L'estació que hi ha sota el dit (marge: píxels del voltant), o null
  function sota(p, marge = 0) {
    if (!mapa.getLayer(CAPA)) { return null; }
    const f = mapa.queryRenderedFeatures([[p.x - marge, p.y - marge], [p.x + marge, p.y + marge]], { layers: [CAPA] })[0];
    return (f && llista[f.properties.i]) || null;
  }
  if (!c.MOBIL) {
    mapa.on('mouseenter', CAPA, () => { mapa.getCanvas().style.cursor = 'pointer'; });
    mapa.on('mouseleave', CAPA, () => { mapa.getCanvas().style.cursor = ''; });
  }
  c.llegenda.addEventListener('click', (e) => { if (e.target.closest('.n3-est-tot')) { c.tot(); } });
  if (window.xemaViu) { window.xemaViu(() => { if (E.clau === 'avui' && c.caixella.checked && !c.amagat()) { posaDia(); } }); }   // cada 10 min, com els punts de la portada
  return { posaDia, sota, obre, tanca, get llista() { return llista; } };
}
