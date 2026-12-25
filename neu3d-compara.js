// Compara dues dates a la vista 3D (neu3d.html): una cortina de debò sobre el mapa. A l'esquerra de la línia hi ha la neu
// d'una data i a la dreta la d'una altra; la línia es queda quieta a la pantalla mentre gires, inclines o t'apropes.
// Es carrega només quan es demana (neu3d.js, obreCompara).
//
// Com es fa amb un sol mapa. MapLibre pinta les capes planes (fons, foto, neu, ombrejat, ruta) sobre una textura per a cada
// peça de relleu i després dibuixa el relleu amb aquesta textura. Si entre les capes planes n'hi ha una que no ho és, en fa
// dues tandes («piles»), i cada una dibuixa el relleu un cop. Aquí es posa una segona còpia de les capes, amb la neu de
// l'altra data, darrere d'un separador buit; i cada pila es retalla a la seva banda amb gl.scissor. Per tant:
//  · els píxels que s'omplen són els mateixos que sense cortina (cada un, d'una sola pila);
//  · moure la línia no recalcula cap peça: només torna a dibuixar el relleu;
//  · el que costa és tornar a passar la malla del relleu i una textura més per peça.
// Dos mapes de costat (el que fan altres visors) duplicarien les peces, la memòria i les descàrregues.
// Per això, mentre el mapa es mou es dibuixa només la data de la dreta, que costa el mateix que sense cortina, i la cortina torna quan pares.
// Arrossegar la línia no mou el mapa: s'hi veuen sempre les dues dates.
const PRE = 'cmp-', TALL = 'cmp-tall', DAVANT = 'ruta-punts';
const PLANES = { background: 1, fill: 1, line: 1, raster: 1, hillshade: 1, 'color-relief': 1 };
const FORA = { 'orto-hd': 1, neu: 1, neu2: 1, terreny: 1, gruix: 1 };   // la neu va a part; les capes de dades tanquen la comparació

const TXT = {
  ca: { a: 'Data de l\'esquerra', b: 'Data de la dreta', linia: 'Línia que separa les dues dates', valor: '{x}\u00a0% del mapa amb la data de l\'esquerra',
    temp: 'Temporada', aquesta: 'Aquesta temporada', altres: 'Els mateixos dies, altres anys', ultima: 'última',
    nota: '<b>Esquerra, {A}:</b> {x} de neu al Pirineu català. <b>Dreta, {B}:</b> {y}.', notaSense: '<b>Esquerra:</b> {A}. <b>Dreta:</b> {B}.',
    setm: 'Són mapes setmanals de Sentinel-2: a cada punt hi ha l\'última observació sense núvols dels 14 dies anteriors, amb menys detall que la imatge de l\'última passada. Diuen on hi havia neu, no quanta ni com estava. Mentre mous el mapa només es veu la data de la dreta.',
    novist: 'Una part no es veu, per núvols o perquè la imatge no hi arriba: allà surt el fons tal com és, i no se sap si hi havia neu.' },
  es: { a: 'Fecha de la izquierda', b: 'Fecha de la derecha', linia: 'Línea que separa las dos fechas', valor: '{x}\u00a0% del mapa con la fecha de la izquierda',
    temp: 'Temporada', aquesta: 'Esta temporada', altres: 'Los mismos días, otros años', ultima: 'última',
    nota: '<b>Izquierda, {A}:</b> {x} de nieve en el Pirineo catalán. <b>Derecha, {B}:</b> {y}.', notaSense: '<b>Izquierda:</b> {A}. <b>Derecha:</b> {B}.',
    setm: 'Son mapas semanales de Sentinel-2: en cada punto está la última observación sin nubes de los 14 días anteriores, con menos detalle que la imagen de la última pasada. Dicen dónde había nieve, no cuánta ni cómo estaba. Mientras mueves el mapa solo se ve la fecha de la derecha.',
    novist: 'Una parte no se ve, por nubes o porque la imagen no llega: ahí sale el fondo tal como es, y no se sabe si había nieve.' },
  en: { a: 'Date on the left', b: 'Date on the right', linia: 'Line between the two dates', valor: '{x}% of the map shows the date on the left',
    temp: 'Season', aquesta: 'This season', altres: 'Same days, other years', ultima: 'latest',
    nota: '<b>Left, {A}:</b> {x} of snow in the Catalan Pyrenees. <b>Right, {B}:</b> {y}.', notaSense: '<b>Left:</b> {A}. <b>Right:</b> {B}.',
    setm: 'These are weekly Sentinel-2 maps: each point shows the last cloud-free observation of the previous 14 days, in less detail than the image of the latest pass. They show where there was snow, not how much or what it was like. While you move the map, only the date on the right is shown.',
    novist: 'Part of it is not visible, because of clouds or because the image does not reach it: the background shows there as it is, and there is no telling whether there was snow.' }
};
const ESTIL = '.n3-cmp-linia{position:absolute;top:0;bottom:0;left:50%;width:0;pointer-events:none}' +
  '.n3-cmp-linia::before{content:"";position:absolute;top:0;bottom:0;left:-1.5px;width:3px;background:#fff;box-shadow:0 0 0 1px rgba(8,17,32,.35),0 0 10px rgba(8,17,32,.45)}' +
  '.n3-cmp-pom{position:absolute;top:54%;left:-24px;width:48px;height:48px;margin:-24px 0 0;padding:0;border:0;border-radius:50%;background:none;cursor:ew-resize;touch-action:none;pointer-events:auto;-webkit-tap-highlight-color:transparent}' +
  '.n3-cmp-pom::before{content:"";position:absolute;inset:4px;border-radius:50%;background:#fff;box-shadow:0 1px 8px rgba(8,17,32,.5)}' +
  '.n3-cmp-pom svg{position:absolute;inset:4px;width:40px;height:40px;fill:none;stroke:#0a1628;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}' +
  '.n3-cmp-pom:focus-visible{outline:3px solid #ffd43b;outline-offset:0}' +
  '.n3-cmp-dates{display:flex;justify-content:space-between;gap:10px;margin-top:6px;padding-right:46px}' +
  '.n3-cmp-dates select{pointer-events:auto;appearance:none;-webkit-appearance:none;max-width:48%;min-height:38px;padding:0 32px 0 13px;border-radius:999px;border:1px solid rgba(255,255,255,.34);color:#fff;font:600 .92rem/1.2 inherit;font-family:inherit;cursor:pointer;text-overflow:ellipsis;' +
  'background:rgba(8,17,32,.78) url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 12 12\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M2.5 4.5 6 8l3.5-3.5\'/%3E%3C/svg%3E") no-repeat right 12px center/12px}' +
  '.n3-cmp-dates select:focus-visible{outline:3px solid #ffd43b;outline-offset:1px}.n3-cmp-dates option,.n3-cmp-dates optgroup{color:#0a1628;background:#fff}' +
  '.n3-cmp-on .n3-data,.n3-cmp-on .n3-llum{display:none}.n3-cmp-linia,.n3-cmp-dates select{transition:opacity .15s}.n3-cmp-nomes .n3-cmp-linia{opacity:0}.n3-cmp-nomes .n3-cmp-dates select:first-child{opacity:.35}' +
  '@media (max-width:700px){.n3-cmp-dates{padding-right:0}.n3-cmp-dates{gap:8px}.n3-cmp-dates select{flex:1 1 0;min-width:0;max-width:170px;min-height:44px;font-size:16px}.n3-cmp-on.n3-escena-caixa .maplibregl-ctrl-top-right{top:6rem}}' +
  // A les pantalles estretes l'any s'ha de llegir sencer
  '@media (max-width:385px){.n3-cmp-dates select{padding:0 22px 0 9px;background-position:right 8px center;background-size:10px}}@media (max-width:345px){.n3-cmp-dates select{padding:0 5px;background-image:none;text-align:center;text-align-last:center}}';

const posa = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
const temporada = (d) => { const a = Number(d.slice(0, 4)); return Number(d.slice(5, 7)) >= 8 ? a : a - 1; };
const dies = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
const nomTemp = (a) => a + '-' + String(a + 1).slice(2);

// ---------- El retall de cada pila ----------
// retall.p: on és la línia (0-1). retall.nomes: dibuixa només la dreta. Torna null si MapLibre no té les peces que cal
// (una versió nova): llavors no hi ha cortina i es diu, en lloc de pintar una data a sobre de l'altra.
export function posaRetall(mapa, retall) {
  const p = mapa.painter, rtt0 = p && p.renderToTexture, fb = p && p.context && p.context.bindFramebuffer, gl = p && p.context && p.context.gl;
  if (!rtt0 || typeof rtt0.renderLayer !== 'function' || typeof rtt0.prepareForRender !== 'function' || !fb || typeof fb.set !== 'function' || !gl || typeof p.render !== 'function') { return null; }
  const render = p.render, set = fb.set, pedacats = new Set();
  let dins = null;
  const banda = (pila) => {
    const x = Math.round(Math.min(1, Math.max(0, retall.p)) * p.width);
    if (pila > 1) { return; }
    gl.enable(gl.SCISSOR_TEST);
    if (pila === 0) { gl.scissor(x, 0, Math.max(0, p.width - x), p.height); } else { gl.scissor(0, 0, x, p.height); }
  };
  fb.set = function (v) {
    set.call(fb, v);
    if (dins && v === null && !retall.nomes) { banda(dins._stacks.length - 1); }   // MapLibre es posa a dibuixar el relleu d'aquesta pila
  };
  const pedaca = (rtt) => {
    if (!rtt || pedacats.has(rtt)) { return; }   // MapLibre en fa un de nou cada cop que canvia el relleu (exagerat o no)
    pedacats.add(rtt);
    const pinta = rtt.renderLayer;
    rtt.renderLayer = function (...a) {
      const peces = this._renderableTiles, segona = retall.nomes && this._stacks.length === 2 && this._prevRenderedToTexture;
      dins = this; if (segona) { this._renderableTiles = []; }
      try { return pinta.apply(this, a); } finally { dins = null; if (segona) { this._renderableTiles = peces; } gl.disable(gl.SCISSOR_TEST); }
    };
  };
  p.render = function (...a) { pedaca(p.renderToTexture); return render.apply(p, a); };
  return () => {
    delete p.render; delete fb.set; pedacats.forEach((r) => { delete r.renderLayer; });
    if (p.render !== render) { p.render = render; }
    if (fb.set !== set) { fb.set = set; }
    gl.disable(gl.SCISSOR_TEST);
  };
}

// ---------- La comparació ----------
// c: el que cal de neu3d.js (mapa, caixa, E, capes, enviaCapa, oblida, urlNeu, lleuger, detall, canviant, LANG, MOBIL, reduit, dataL, nfL, nota, canvia)
export function creaCompara(c, inici) {
  const { mapa, caixa, E, capes, LANG } = c, T = TXT[LANG] || TXT.ca, idx = capes._tl;
  if (!idx || !idx.temporades) { return null; }
  const setmanes = Object.values(idx.temporades).flat().filter((f) => f.f && !f.amaga && (f.vist == null || f.vist >= c.minVist)).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (setmanes.length < 2) { return null; }
  const retall = { p: inici.p != null ? inici.p : 0.5, nomes: false };
  let treuRetall = posaRetall(mapa, retall);
  if (!treuRetall) { return null; }

  const perDia = Object.fromEntries(setmanes.map((f) => [f.d, f])), ultima = setmanes[setmanes.length - 1].d;
  const propera = (d, marge) => { const m = setmanes.reduce((x, f) => (!x || dies(f.d, d) < dies(x.d, d) ? f : x), null); return m && dies(m.d, d) <= marge ? m.d : null; };
  const anysEnrere = (d, n) => (Number(d.slice(0, 4)) - n) + d.slice(4).replace('-02-29', '-02-28');
  const tria = { b: propera(inici.b || ultima, 10) || ultima };
  tria.a = (inici.a && propera(inici.a, 10)) || propera(anysEnrere(tria.b, 1), 10) || setmanes[0].d;
  if (tria.a === tria.b) { tria.a = propera(anysEnrere(tria.b, 1), 10) || setmanes[0].d; }

  const llarga = (d) => (LANG === 'en' ? c.dataL(d) + ', ' : c.dataL(d) + ' ') + d.slice(0, 4);
  const km2 = (f) => (f.neu_ha == null ? null : c.nfL(Math.round(f.neu_ha / 100)) + '\u00a0km²');

  // ----- La neu de cada banda -----
  const clauDe = (d) => PRE + d, vives = new Set();
  function capaDe(d) {
    const k = clauDe(d);
    if (!capes[k]) {
      const f = perDia[d], v = '?v=' + (idx.v || 1);
      // El mapa setmanal en alta (2.000 px); al mòbil, el de les altres regions en normal, per no gastar memòria
      const fitxer = (g, hd) => (hd && g.hd ? g.hd : g.f);
      const parts = [{ url: fitxer(f, true) + v, limits: idx.limits }];
      E.regions.forEach((R) => {
        const g = R.idx && Object.values(R.idx.temporades || {}).flat().find((x) => x.f && !x.amaga && (x.d === d || (f.ara && x.ara)));
        if (g) { parts.push({ url: R.R.carpeta + '/' + fitxer(g, !c.MOBIL) + '?v=' + (R.idx.v || 1), limits: R.idx.limits }); }
      });
      capes[k] = { parts, suau: true }; c.enviaCapa(k);
    }
    vives.add(k); return k;
  }
  // Es queden a la memòria les dues dates que es veuen; les altres es deixen anar
  function neteja() { vives.forEach((k) => { if (k !== clauDe(tria.a) && k !== clauDe(tria.b)) { vives.delete(k); delete capes[k]; c.oblida(k); } }); }

  const neu = mapa.getStyle().sources.neu, font = (k) => ({ ...neu, tiles: [c.urlNeu(k)] });
  mapa.addSource(PRE + 'a', font(capaDe(tria.a))); mapa.addSource(PRE + 'b', font(capaDe(tria.b)));
  const capaNeu = (id, source) => ({ id, type: 'raster', source, paint: { 'raster-fade-duration': 0 } });
  const originals = mapa.getStyle().layers, fi = originals.findIndex((l) => l.id === DAVANT), planes = originals.slice(0, fi).filter((l) => PLANES[l.type]);
  mapa.addLayer({ id: TALL, type: 'circle', source: 'ruta-punts', filter: ['==', ['get', 't'], '-'] }, DAVANT);
  const copies = [];
  // El detall de quan el mapa és quiet (textures grans i foto més fina) s'atura mentre es compara: amb dos relleus demanaria el doble de memòria
  c.detall(false);
  planes.forEach((l) => {
    if (l.id === 'neu') { mapa.addLayer(capaNeu(PRE + 'neu-a', PRE + 'a'), DAVANT); return; }
    if (FORA[l.id]) { return; }
    copies.push(l.id); mapa.addLayer({ ...l, id: PRE + l.id }, DAVANT);
  });
  mapa.addLayer(capaNeu(PRE + 'neu-b', PRE + 'b'), planes[planes.findIndex((l) => l.id === 'neu') + 1].id);
  mapa.setLayoutProperty('neu', 'visibility', 'none');
  // Les còpies segueixen les originals: si canvies el fons del mapa o la llum, canvia a les dues bandes
  let penja = 0;
  function mira() {
    penja = 0; if (!viva) { return; }
    const estil = mapa.getStyle(); if (!estil || !estil.layers) { return; }   // el navegador ha tret la memòria gràfica al mapa i l'està refent
    const ara = Object.fromEntries(estil.layers.map((l) => [l.id, l]));
    copies.forEach((id) => {
      const o = ara[id], k = ara[PRE + id]; if (!o || !k) { return; }
      const vo = (o.layout && o.layout.visibility) || 'visible', vk = (k.layout && k.layout.visibility) || 'visible';
      if (vo !== vk) { mapa.setLayoutProperty(PRE + id, 'visibility', vo); }
      const po = o.paint || {}, pk = k.paint || {};
      Object.keys(po).forEach((n) => { if (JSON.stringify(po[n]) !== JSON.stringify(pk[n])) { mapa.setPaintProperty(PRE + id, n, po[n]); } });
    });
  }
  const segueix = () => { if (!penja) { penja = requestAnimationFrame(mira); } };
  let viva = true;
  mapa.on('styledata', segueix);
  // Si el telèfon pren la memòria gràfica (en tornar d'una altra aplicació), MapLibre es fa un pintor nou: s'hi torna a posar el retall
  let pintor = mapa.painter;
  const refeta = () => { if (mapa.painter !== pintor) { const t = posaRetall(mapa, retall); if (t) { treuRetall = t; pintor = mapa.painter; mapa.triggerRepaint(); } } };
  mapa.on('render', refeta);

  // ----- La línia i les dates -----
  const escena = caixa.closest('.n3-escena-caixa'), st = document.createElement('style'); st.textContent = ESTIL; document.head.append(st);
  const linia = document.createElement('div'); linia.className = 'n3-cmp-linia';
  linia.innerHTML = '<button type="button" class="n3-cmp-pom" role="slider" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="m15 14-6 6 6 6M25 14l6 6-6 6"/></svg></button>';
  const pom = linia.firstChild; pom.setAttribute('aria-label', T.linia);
  // Dins del mapa i abans dels rètols i les fitxes, que han de quedar a sobre
  const cv = mapa.getCanvasContainer(); cv.after(linia);
  const dates = document.createElement('div'); dates.className = 'n3-cmp-dates';
  const selA = document.createElement('select'), selB = document.createElement('select');
  selA.setAttribute('aria-label', T.a); selB.setAttribute('aria-label', T.b); dates.append(selA, selB);
  escena.querySelector('.n3-sobre').append(dates); escena.classList.add('n3-cmp-on');
  function omple() {
    const t0 = temporada(ultima), op = (f) => '<option value="' + f.d + '">' + llarga(f.d) + '</option>', grup = (nom, l) => (l.length ? '<optgroup label="' + nom + '">' + l.map(op).join('') + '</optgroup>' : '');
    const enrere = setmanes.slice().reverse(), anys = [...new Set(enrere.map((f) => temporada(f.d)))];
    // Primer el més buscat: aquesta temporada i, tot seguit, aquests mateixos dies dels altres anys
    const mateix = anys.filter((a) => a !== t0).map((a) => propera(anysEnrere(ultima, t0 - a), 10)).filter(Boolean).map((d) => perDia[d]), ja = new Set(mateix.map((f) => f.d));
    const h = grup(T.aquesta, enrere.filter((f) => temporada(f.d) === t0)) + grup(T.altres, mateix) +
      anys.filter((a) => a !== t0).map((a) => grup(T.temp + ' ' + nomTemp(a), enrere.filter((f) => temporada(f.d) === a && !ja.has(f.d)))).join('');
    selA.innerHTML = h; selB.innerHTML = h;
  }
  // El que no es veia no es pinta: es diu aquí i en tocar el punt. El mateix llindar que sota la data (MIN_TAPAT, neu3d.js)
  const tapat = (d) => [perDia[d], ...E.regions.map((R) => R.idx && Object.values(R.idx.temporades || {}).flat().find((x) => x.d === d && x.f && !x.amaga))].some((f) => f && f.vist != null && (1 - f.vist) * 100 >= 5);
  function escriu() {
    selA.value = tria.a; selB.value = tria.b;
    const fa = perDia[tria.a], fb = perDia[tria.b], o = { A: llarga(tria.a), B: llarga(tria.b), x: km2(fa), y: km2(fb) };
    c.nota.innerHTML = '<span>' + posa(o.x && o.y ? T.nota : T.notaSense, o) + '</span> <span>' + T.setm + '</span>' + (tapat(tria.a) || tapat(tria.b) ? ' <span>' + T.novist + '</span>' : ''); c.nota.hidden = false;
  }
  function mou(p) {
    retall.p = Math.min(1, Math.max(0, p));
    linia.style.left = (retall.p * 100).toFixed(2) + '%';
    const x = Math.round(retall.p * 100); pom.setAttribute('aria-valuenow', x); pom.setAttribute('aria-valuetext', posa(T.valor, { x }));
    mapa.triggerRepaint();
  }
  function posaData(banda, d) {
    d = propera(d, 10); if (!d || tria[banda] === d) { escriu(); return; }
    // La mateixa data a les dues bandes no compara res: es giren
    const altra = banda === 'a' ? 'b' : 'a'; if (tria[altra] === d) { tria[altra] = tria[banda]; }
    tria[banda] = d; pintaNeu(); escriu(); c.canvia(true);
  }
  function pintaNeu() { ['a', 'b'].forEach((k) => { const u = c.urlNeu(capaDe(tria[k])), s = mapa.getSource(PRE + k); if (s.tiles[0] !== u) { s.setTiles([u]); } }); neteja(); }
  selA.addEventListener('change', () => posaData('a', selA.value)); selB.addEventListener('change', () => posaData('b', selB.value));

  // ----- Arrossegar la línia -----
  const vora = 26;   // la línia no surt mai de la pantalla: sempre es pot tornar a agafar
  let arrossega = null;
  const limita = (x, w) => Math.min(w - vora, Math.max(vora, x)) / w;
  pom.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect(); atura();
    arrossega = { dx: e.clientX - r.left - retall.p * r.width }; pom.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); pom.focus({ preventScroll: true, focusVisible: false });
    c.lleuger(true);   // mentre s'arrossega, tan lleuger com quan gires el mapa
  });
  pom.addEventListener('pointermove', (e) => { if (arrossega) { const r = cv.getBoundingClientRect(); mou(limita(e.clientX - r.left - arrossega.dx, r.width)); } });
  const deixa = () => { if (arrossega) { arrossega = null; c.lleuger(false); c.canvia(); } };
  pom.addEventListener('pointerup', deixa); pom.addEventListener('pointercancel', deixa); pom.addEventListener('lostpointercapture', deixa);
  pom.addEventListener('keydown', (e) => {
    const q = { ArrowLeft: -0.03, ArrowDown: -0.03, ArrowRight: 0.03, ArrowUp: 0.03, PageDown: -0.15, PageUp: 0.15 }[e.key], w = cv.clientWidth;
    if (q == null && e.key !== 'Home' && e.key !== 'End') { return; }
    e.preventDefault(); e.stopPropagation(); atura();
    mou(limita((e.key === 'Home' ? 0 : e.key === 'End' ? 1 : retall.p + q) * w, w)); c.canvia();
  });

  // ----- Mentre el mapa es mou, una sola data -----
  // La cortina torna un moment després de parar, perquè no faci pampallugues entre dos gestos seguits
  // (canviar la resolució també dispara movestart i moveend: aquests no compten, canviant)
  let espera = 0;
  const comenca = () => { if (c.canviant()) { return; } clearTimeout(espera); retall.nomes = true; escena.classList.add('n3-cmp-nomes'); };
  const torna = () => { if (viva && !mapa.isMoving()) { retall.nomes = false; escena.classList.remove('n3-cmp-nomes'); mapa.triggerRepaint(); } };
  const para = () => { if (retall.nomes && !c.canviant()) { clearTimeout(espera); espera = setTimeout(torna, 300); } };
  mapa.on('movestart', comenca); mapa.on('moveend', para);

  // ----- Un moviment curt, el primer cop, perquè es vegi que la línia es mou -----
  let anim = 0;
  const atura = () => { cancelAnimationFrame(anim); anim = 0; };
  function ensenya() {
    if (!viva || c.reduit || inici.p != null || arrossega) { return; }
    const t0 = performance.now(), D = 1300;
    const pas = (t) => { const f = Math.min(1, Math.max(0, (t - t0) / D)); mou(0.5 + 0.12 * Math.sin(f * Math.PI * 2) * (1 - f * 0.4)); anim = f < 1 && viva ? requestAnimationFrame(pas) : 0; };
    anim = requestAnimationFrame(pas);
  }
  omple(); escriu(); mou(retall.p);
  if (mapa.isMoving()) { comenca(); }
  mapa.once('idle', ensenya);

  return {
    get estat() { return { a: tria.a, b: tria.b, p: Math.round(retall.p * 100) }; },
    posaData,
    refes: pintaNeu,             // ha canviat la llum de l'hora o els colors de la neu
    tanca() {
      viva = false; atura(); clearTimeout(espera); cancelAnimationFrame(penja);
      mapa.off('styledata', segueix); mapa.off('movestart', comenca); mapa.off('moveend', para); mapa.off('render', refeta); mapa.off('idle', ensenya);
      treuRetall();
      mapa.getStyle().layers.filter((l) => l.id.startsWith(PRE)).forEach((l) => mapa.removeLayer(l.id));
      [PRE + 'a', PRE + 'b'].forEach((s) => mapa.removeSource(s));
      mapa.setLayoutProperty('neu', 'visibility', E.capa === 'cap' ? 'visible' : 'none'); c.detall(true);
      vives.forEach((k) => { delete capes[k]; c.oblida(k); }); vives.clear();
      linia.remove(); dates.remove(); st.remove(); escena.classList.remove('n3-cmp-on', 'n3-cmp-nomes'); c.nota.hidden = true; c.nota.innerHTML = '';
    }
  };
}
