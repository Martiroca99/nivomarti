// Pàgina «Neu en 3D»: el que es mou. Es baixa quan es demana per primer cop (neu3d.js, moviment()).
//   L'hivern en moviment: la neu dels dies amb una imatge clara de Sentinel-2, un darrere l'altre. Entre dues imatges no es
//     calcula res: la data canvia de cop i la barra del temps deixa el buit que hi va haver.
//   Vol sobre la ruta: la càmera segueix la traça i es veuen l'altitud i el gruix estimat del punt on passa.
// Res no arrenca sol. Tot es pot aturar, i si el sistema demana menys animacions no hi ha vol: s'avança a salts, tocant.
// Els textos són aquí en els tres idiomes (translate="no": el traductor del web no els ha de tornar a tocar).
export const TXT = {
  ca: { play: 'Reprodueix', pausa: 'Pausa', torna: 'Torna a començar', seg: 'Avança', tanca: 'Tanca', film: "L'hivern en moviment", vol: 'Vol sobre la ruta', data: 'Dia de la imatge', punt: 'Punt de la ruta',
    nevats: 'nevats', on: ' al Pirineu català', carrega: 'Carregant la neu…', ko: "No s'ha pogut carregar aquesta imatge.", alt: 'Altitud', gruix: 'Gruix estimat', calc: 'calculant…', gko: 'ara no es pot calcular', fora: "fora de l'àrea", sense: 'sense neu', sensedada: 'sense dada',
    menys: 'menys de 10\u00a0cm', quasi: 'menys de 5\u00a0cm', uns: 'uns {0}\u00a0cm', entre: 'entre {0} i {1}\u00a0cm', de: '{0} de {1}\u00a0km',
    nova: 'El gruix inclou la neu caiguda després de la imatge.',
    avis: 'El vol no diu si la ruta és segura. Abans de sortir, mira el {bpa} i el {geo}.', bpa: "butlletí de perill d'allaus", geo: "Geoíndex d'allaus de l'ICGC" },
  es: { play: 'Reproducir', pausa: 'Pausa', torna: 'Volver a empezar', seg: 'Avanzar', tanca: 'Cerrar', film: 'El invierno en movimiento', vol: 'Vuelo sobre la ruta', data: 'Día de la imagen', punt: 'Punto de la ruta',
    nevats: 'nevados', on: ' en el Pirineo catalán', carrega: 'Cargando la nieve…', ko: 'No se ha podido cargar esta imagen.', alt: 'Altitud', gruix: 'Espesor estimado', calc: 'calculando…', gko: 'ahora no se puede calcular', fora: 'fuera del área', sense: 'sin nieve', sensedada: 'sin dato',
    menys: 'menos de 10\u00a0cm', quasi: 'menos de 5\u00a0cm', uns: 'unos {0}\u00a0cm', entre: 'entre {0} y {1}\u00a0cm', de: '{0} de {1}\u00a0km',
    nova: 'El espesor incluye la nieve caída después de la imagen.',
    avis: 'El vuelo no dice si la ruta es segura. Antes de salir, mira el {bpa} y el {geo}.', bpa: 'boletín de peligro de aludes', geo: 'Geoíndex de aludes del ICGC' },
  en: { play: 'Play', pausa: 'Pause', torna: 'Play again', seg: 'Move on', tanca: 'Close', film: 'The winter in motion', vol: 'Flight over the route', data: 'Image date', punt: 'Point on the route',
    nevats: 'of snow', on: ' in the Catalan Pyrenees', carrega: 'Loading the snow…', ko: 'This image could not be loaded.', alt: 'Altitude', gruix: 'Estimated depth', calc: 'calculating…', gko: 'not available right now', fora: 'outside the area', sense: 'no snow', sensedada: 'no data',
    menys: 'under 10\u00a0cm', quasi: 'under 5\u00a0cm', uns: 'about {0}\u00a0cm', entre: '{0} to {1}\u00a0cm', de: '{0} of {1}\u00a0km',
    nova: 'The depth includes snow that fell after the image.',
    avis: 'The flight does not tell you whether the route is safe. Before you go, check the {bpa} and the {geo}.', bpa: 'avalanche bulletin', geo: 'ICGC avalanche Geoíndex' }
};
// El gruix en paraules, amb la regla de la fitxa del punt d'aquest mapa (filaGruix, a neu3d-punt.js): el model no dona menys de 5 cm, i
// allà on la imatge que es veu té neu, o no s'hi veu, el terra no es pot donar per pelat
export function textGruix(g, neu, T) {
  return g < 1 ? (neu === 'sense' ? T.sense : T.quasi) : g < 10 ? T.menys : posa(T.uns, Math.round(g / 5) * 5);
}
const URL_BPA = 'https://bpa.icgc.cat/', URL_GEO = window.URL_GEOINDEX;
const ICONES = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5Z"/></svg>',
  pausa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/></svg>',
  seg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5.5v13l9-6.5ZM16 5.5h2.5v13H16z"/></svg>',
  tanca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
};
// L'estil, aquí i no a estil.css: només el fa servir aquesta pàgina, i només si algú ho engega
const ESTIL = `
.n3-mou{position:absolute;left:0;right:0;bottom:0;z-index:3;display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:.2rem .5rem;padding:1.4rem .6rem .5rem;color:#fff;background:linear-gradient(rgba(8,17,32,0),rgba(8,17,32,.82) 30%,rgba(8,17,32,.93))}
.n3-mou button{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:#fff;cursor:pointer;padding:0}
.n3-mou button svg{width:24px;height:24px;fill:currentColor}
.n3-mou .n3-mou-play{background:#fff;color:#0d1e34}
.n3-mou button:focus-visible,.n3-mou input:focus-visible{outline:3px solid #8fc0ff;outline-offset:2px}
.n3-mou-pista{position:relative;height:44px}
.n3-mou-graf{position:absolute;inset:0 0 14px;pointer-events:none}
.n3-mou-graf canvas{position:absolute;inset:0;width:100%;height:100%}
.n3-mou-graf i{position:absolute;bottom:0;width:5px;margin-left:-2.5px;border-radius:2px 2px 0 0;background:rgba(255,255,255,.42)}
.n3-mou-graf i.ara{background:#ffd43b}
.n3-mou-eix{position:absolute;left:0;right:0;bottom:-3px;height:14px;font-size:11px;line-height:14px;color:#c7d6e8;pointer-events:none;white-space:nowrap}
.n3-mou-eix span{position:absolute}
.n3-mou-pista input{position:absolute;left:0;right:0;bottom:7px;width:100%;height:16px;margin:0;-webkit-appearance:none;appearance:none;background:none;cursor:pointer;touch-action:none}
.n3-mou-pista input::before{content:"";position:absolute;inset:-26px 0 -8px}
.n3-mou-pista input::-webkit-slider-runnable-track{height:2px;background:rgba(255,255,255,.5)}
.n3-mou-pista input::-moz-range-track{height:2px;background:rgba(255,255,255,.5)}
.n3-mou-pista input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-7px;border-radius:50%;border:2px solid #0d1e34;background:#ffd43b}
.n3-mou-pista input::-moz-range-thumb{width:12px;height:12px;border-radius:50%;border:2px solid #0d1e34;background:#ffd43b}
.n3-mou-nota{grid-column:1/-1;margin:.35rem .2rem 0;font-size:.8rem;line-height:1.35;color:#dbe7f6}
.n3-mou-nota a{color:#fff;text-decoration:underline}
.n3-mou-nota:empty{display:none}
.amb-mou .n3-controls,.amb-mou .n3-llum{display:none}
.amb-mou .maplibregl-ctrl-bottom-right,.amb-mou .maplibregl-ctrl-bottom-left{bottom:var(--mou-h,7rem)!important}
.n3-data.gran span{font-size:.82rem}
.n3-data.gran>span{display:block}
.n3-data.gran>b{display:block;font-size:min(1.5rem,5.3vw);line-height:1.2;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
@media(max-width:600px){.amb-mou .n3-data:not(.gran){font-size:.74rem}}
.n3-vol{display:flex;flex-wrap:wrap;gap:.2rem 1.5rem;margin:.25rem 0 .1rem;text-shadow:0 1px 3px rgba(4,10,20,.85)}
.n3-vol div{display:flex;flex-direction:column}
.n3-vol span{font-size:.78rem;color:#c7d6e8}
.n3-vol b{font-size:1.5rem;line-height:1.15;font-variant-numeric:tabular-nums;white-space:nowrap}
.n3-vol small{font-size:.8rem;color:#c7d6e8;min-height:1.2em;font-variant-numeric:tabular-nums}
.n3-vol em{font-style:normal;font-size:.62rem;font-weight:700;letter-spacing:.05em;padding:1px 5px;border-radius:99px;background:#ffd43b;color:#0d1e34;text-shadow:none;vertical-align:1px}
.n3-vol-punt{width:18px;height:18px;border-radius:50%;background:#ffd43b;border:3px solid #0d1e34;box-shadow:0 0 0 2px #fff;pointer-events:none}
@media(max-width:600px){.n3-data.gran span{font-size:.76rem}.n3-data.gran .n3-sep{display:none}.n3-data.gran .n3-font{display:block}.n3-vol b{font-size:1.25rem}.n3-mou-nota{font-size:.76rem}}
@media(max-width:350px){.n3-data.gran .n3-on{display:none}.n3-vol{column-gap:.6rem}.n3-vol b{font-size:1.1rem}.n3-vol span,.n3-vol small{font-size:.7rem}.n3-vol em{font-size:.55rem;padding:1px 4px}}
@media(max-height:500px){.n3-mou-nota{margin-top:.1rem}.n3-vol{float:left;margin-right:1.4rem}}
`;

const DIA = 864e5, dies = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const posa = (s, ...v) => v.reduce((x, y, i) => x.replace('{' + i + '}', y), s);
const PAS = 25;   // metres entre mostres de la ruta (PAS_RUTA de neu3d.js)

// =================== CÀMERA DEL VOL (funcions pures: .github/scripts/prova_neu3d_moviment.mjs) ===================
// Mitjana gaussiana d'una llista; a les puntes es repeteix el primer o l'últim valor
export function suavitza(a, sigma) {
  if (sigma < 0.3) { return Float64Array.from(a); }
  const r = Math.ceil(sigma * 2.5), w = [], n = a.length, out = new Float64Array(n); let tot = 0;
  for (let k = -r; k <= r; k++) { const v = Math.exp(-k * k / (2 * sigma * sigma)); w.push(v); tot += v; }
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -r; k <= r; k++) { s += w[k + r] * a[Math.min(n - 1, Math.max(0, i + k))]; } out[i] = s / tot; }
  return out;
}
// Màxim en una finestra de ±r mostres
export function maxim(a, r) { return Float64Array.from(a, (_, i) => { let m = -Infinity; for (let k = Math.max(0, i - r); k <= Math.min(a.length - 1, i + r); k++) { m = Math.max(m, a[k]); } return m; }); }
// Segons que dura el vol: uns 10 per km, entre 40 i 180
export const durada = (metres) => Math.max(40, Math.min(180, 25 + metres / 1000 * 7));
// Per on passa la càmera. m: mostres de la ruta [{lat, lon, alt}] cada 25 m. enrere i amunt: metres respecte del punt que mira.
// Torna, per a cada mostra, el punt mirat (x, y en metres des del primer punt; z) i la posició de la càmera, sense l'altura definitiva
export function cami(m, enrere) {
  const kx = 111320 * Math.cos(m[0].lat * Math.PI / 180), ky = 110574, n = m.length, v = (n - 1) * PAS / durada((n - 1) * PAS), perSegon = v / PAS;
  const alts = m.map((p) => p.alt); let ult = alts.find((a) => a != null); if (ult == null) { ult = 0; }
  const x = suavitza(m.map((p) => (p.lon - m[0].lon) * kx), perSegon * 1.2), y = suavitza(m.map((p) => (p.lat - m[0].lat) * ky), perSegon * 1.2);
  const z = suavitza(alts.map((a) => (ult = a == null ? ult : a)), perSegon * 1.2);
  // Rumb: cap on va la ruta, sense salts de 360°. On la ruta gira en rodó o es queda al mateix lloc, val el rumb d'abans
  const w = Math.max(2, Math.round(perSegon * 1.5)), rumb = new Float64Array(n); let ant = null;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n - 1, i + w), dx = x[b] - x[a], dy = y[b] - y[a];
    if (Math.hypot(dx, dy) < PAS) { rumb[i] = ant == null ? NaN : ant; continue; }
    let r = Math.atan2(dx, dy); if (ant != null) { r += Math.round((ant - r) / (2 * Math.PI)) * 2 * Math.PI; }
    rumb[i] = ant = r;
  }
  const primer = rumb.find((r) => !isNaN(r)); for (let i = 0; i < n && isNaN(rumb[i]); i++) { rumb[i] = primer || 0; }
  const gir = suavitza(rumb, perSegon * 3);   // gira a poc a poc: una ziga-zaga no fa ballar la càmera
  return { n, v, kx, ky, x, y, z, gir, cx: x.map((q, i) => q - Math.sin(gir[i]) * enrere), cy: y.map((q, i) => q - Math.cos(gir[i]) * enrere) };
}
// Altura de la càmera: «amunt» metres sobre el punt mirat o, si hi ha terreny pel mig, prou per passar-hi per sobre.
// terra[i] = altituds del terreny sota la càmera i al llarg de la mirada, a les fraccions FRACCIONS del camí cap al punt
export const FRACCIONS = [0, 0.25, 0.5, 0.75];
export function altura(C, terra, amunt) {
  const zc = C.z.map((z, i) => FRACCIONS.reduce((q, f, k) => {
    const t = terra[i] && terra[i][k]; return t == null ? q : Math.max(q, (t + (k ? 60 : 200) - z * f) / (1 - f));
  }, z + amunt)), s = C.v / PAS;
  return suavitza(maxim(zc, Math.ceil(s * 3)), s * 1.5);
}

// =================== BARRA DE REPRODUCCIÓ ===================
export function crea(ctx) {
  const { E, caixa, reduit, MOBIL, LANG, ml, nf } = ctx, T = TXT[LANG] || TXT.ca;
  const st = document.createElement('style'); st.textContent = ESTIL; document.head.append(st);
  const sobre = caixa.querySelector('.n3-sobre'), dada = document.getElementById('n3-data');
  let demanat = 0;   // l'última reproducció demanada: si mentre se n'espera una se'n demana una altra, guanya l'última
  let tancant = Promise.resolve();   // el darrer tancament: fins que no s'acaba, no se n'obre cap més
  let actiu = null;   // el que hi ha obert: { para(), tanca() }

  // op: { nom, etiqueta, max, valor(v), clic(), tanca() }
  function barra(op) {
    const el = document.createElement('div'); el.className = 'n3-mou'; el.setAttribute('translate', 'no'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', op.nom);
    el.innerHTML = '<button type="button" class="n3-mou-play"></button><div class="n3-mou-pista"><div class="n3-mou-graf" aria-hidden="true"></div><div class="n3-mou-eix" aria-hidden="true"></div>' +
      '<input type="range" min="0" max="' + op.max + '" step="1" value="0" aria-label="' + op.etiqueta + '"></div><button type="button" class="n3-mou-x" aria-label="' + T.tanca + '" title="' + T.tanca + '">' + ICONES.tanca + '</button><p class="n3-mou-nota"></p>';
    const q = (s) => el.querySelector(s), b = { el, play: q('.n3-mou-play'), graf: q('.n3-mou-graf'), eix: q('.n3-mou-eix'), rang: q('input'), nota: q('.n3-mou-nota') };
    b.icona = (k) => { if (b.ic !== k) { b.ic = k; b.play.innerHTML = ICONES[k === 'torna' ? 'play' : k]; b.play.title = T[k]; b.play.setAttribute('aria-label', T[k]); } };
    b.play.addEventListener('click', op.clic); q('.n3-mou-x').addEventListener('click', op.tanca);
    b.rang.addEventListener('input', () => op.valor(Number(b.rang.value)));
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); op.tanca(); } });
    // Si el mapa surt de la pantalla o es canvia de pestanya, s'atura: ningú no ho mira
    const ull = new IntersectionObserver((x) => { if (!x[x.length - 1].isIntersecting) { op.para(); } });
    const amagada = () => { if (document.hidden) { op.para(); } };
    const mida = new ResizeObserver(() => { caixa.style.setProperty('--mou-h', el.offsetHeight + 'px'); if (op.mida) { op.mida(); } });
    b.obre = (llancador) => {
      b.torna = llancador; caixa.append(el); caixa.classList.add('amb-mou'); mida.observe(el);
      const mini = document.querySelector('.cap-mini'), dalt = mini ? mini.getBoundingClientRect().height : 0, r = caixa.getBoundingClientRect();
      if (!document.fullscreenElement && (r.top < dalt || r.bottom > innerHeight)) { scrollTo({ top: scrollY + r.top - dalt - 8, behavior: reduit ? 'auto' : 'smooth' }); }
      b.play.focus({ preventScroll: true });
      setTimeout(() => { if (el.isConnected) { ull.observe(caixa); document.addEventListener('visibilitychange', amagada); } }, 1200);
    };
    b.treu = () => { const aqui = el.contains(document.activeElement); mida.disconnect(); ull.disconnect(); document.removeEventListener('visibilitychange', amagada); el.remove(); caixa.classList.remove('amb-mou'); if (b.torna && aqui) { b.torna.focus({ preventScroll: true }); } };
    return b;
  }

  // =================== L'HIVERN EN MOVIMENT ===================
  // Dues capes de neu, «neu» i «neu2» (a sobre): la imatge següent es prepara a la que no es veu i, quan és sencera, es canvien.
  // Així mai no es veu mig mapa d'un dia i mig d'un altre. El canvi és de cop, com el de la data: MapLibre pinta la neu a la
  // textura del terreny un sol cop per canvi d'estil, i amb una transició d'opacitat s'hi quedaria pintat el dia d'abans.
  const RITME = 1300, LIMIT = 30000;
  async function hivern(llista, llancador) {
    if (actiu) { actiu.tanca(); }
    const torn = ++demanat; await tancant; if (torn !== demanat) { return; }
    const mapa = ctx.mapa(), d0 = llista[0].d, D = Math.max(1, dies(d0, llista[llista.length - 1].d)), pos = llista.map((x) => dies(d0, x.d));
    const F = { i: -1, juga: false, torn: 0, davant: 'neu', prep: null, velles: [], tancat: false };
    const clau = (k) => (llista[k].ara ? 'avui' : llista[k].d);
    E.film = true; ctx.nomesNeu(); ctx.llumFilm(true);   // amb una altra capa a sobre (gruix, hores de sol) no es veuria
    const B = barra({ nom: T.film, etiqueta: T.data, max: D, para, tanca, mida: eix, clic: () => (F.juga ? para() : juga()),
      valor: (v) => {   // a la imatge més propera; amb les fletxes del teclat, a la del costat
        let k = 0; pos.forEach((p, i) => { if (Math.abs(p - v) < Math.abs(pos[k] - v)) { k = i; } });
        if (B.tecla && k === F.dem && v !== pos[k]) { k = Math.max(0, Math.min(llista.length - 1, k + Math.sign(v - pos[k]))); }
        para(); B.rang.value = pos[k]; ves(k);
      } });
    B.rang.addEventListener('keydown', () => { B.tecla = true; }); B.rang.addEventListener('pointerdown', () => { B.tecla = false; });
    const mx = Math.max(1, ...llista.map((x) => x.km2 || 0)), esq = (p) => 'calc(8px + (100% - 16px) * ' + (p / D).toFixed(4) + ')';
    B.graf.innerHTML = llista.map((x, k) => '<i style="left:' + esq(pos[k]) + ';height:' + Math.max(6, (x.km2 || 0) / mx * 100).toFixed(1) + '%"></i>').join('');
    // El primer de cada mes, i només els que hi caben
    function eix() {
      const W = B.eix.offsetWidth; let h = '', ult = -99;
      for (let a = Number(d0.slice(0, 4)), m = Number(d0.slice(5, 7)); ;) {
        const iso = a + '-' + String(m).padStart(2, '0') + '-01', p = Math.max(0, dies(d0, iso)); if (p > D) { break; }
        const x = 8 + (W - 16) * p / D; if (x - ult >= 34 && x < W - 24) { h += '<span style="left:' + Math.max(0, x - 3).toFixed(0) + 'px">' + ctx.mes(iso) + '</span>'; ult = x; }
        if (++m > 12) { m = 1; a++; }
      }
      B.eix.innerHTML = h;
    }
    const font = Object.assign({}, mapa.getStyle().sources.neu, { tiles: [ctx.urlNeu(clau(0))] });
    mapa.addSource('neu2', font);
    mapa.addLayer({ id: 'neu2', type: 'raster', source: 'neu2', paint: { 'raster-fade-duration': 0, 'raster-opacity': 0, 'raster-opacity-transition': { duration: 0 } } }, 'terreny');
    B.obre(llancador); eix();

    const viu = () => !F.tancat && mapa.getLayer('neu2');
    const opaca = (id, v) => { mapa.setPaintProperty(id, 'raster-opacity-transition', { duration: 0, delay: 0 }); mapa.setPaintProperty(id, 'raster-opacity', v); };
    // El detall de quan el mapa és quiet (neu3d.js) repinta el terreny molt fi: mentre passen els dies, no; en pausa, sí
    const detall = (si) => { E.passa = !si; if (si) { ctx.demanaDetall(); } else { ctx.aturaDetall(); } };
    // La neu d'aquest dia, sencera, a la capa que no es veu
    function prepara(k) {
      if (F.prep && F.prep.k === k) { return F.prep.p; }
      const jo = F.prep = { k };
      const fes = async () => {
        const x = llista[k], c = clau(k);
        if (!x.ara) { const r = await fetch(x.url); if (!r.ok) { throw new Error(r.status); } }   // sense la imatge, el mapa sortiria sense neu: abans, un avís
        const meva = () => viu() && F.prep === jo;
        if (!meva()) { return false; }
        ctx.posaDia(x);
        ctx.incompletes.delete(c);
        // Les peces d'un altre dia que encara es calculen caurien en aquesta mateixa capa: primer, que s'acabin
        while (meva() && llista.some((q, i) => i !== F.i && i !== k && ctx.pendents(clau(i)))) { await espera(50); }
        if (!meva()) { return false; }
        const id = F.davant === 'neu' ? 'neu2' : 'neu'; let t0 = performance.now();
        mapa.getSource(id).setTiles([ctx.urlNeu(c)]);
        // Mai a mitges: un tros que no ha arribat semblaria terra sense neu, i amb la data d'una imatge de veritat
        let trencada = false; const falla = (e) => { if (e.sourceId === id) { trencada = true; console.warn('neu 3D', e.error); } };
        mapa.on('error', falla);
        try {
          for (let be = 0; be < 2 && meva();) {
            await espera(50); if (mapa.isMoving()) { t0 = Math.max(t0, performance.now() - 1000); }   // amb el mapa en moviment, cada cop calen trossos nous: no és que fallin
            if (trencada || ctx.incompletes.has(c) || performance.now() - t0 > LIMIT) { throw new Error('incompleta'); }
            be = performance.now() - t0 > 100 && !ctx.pendents(c) && mapa.isSourceLoaded(id) ? be + 1 : 0;
          }
        } finally { mapa.off('error', falla); }
        return meva();   // fals si, mentrestant, se n'ha demanat una altra o ha canviat la llum o els colors
      };
      jo.p = fes(); jo.p.catch(() => {});
      return jo.p;
    }
    function canvia(k) {
      const nou = F.davant === 'neu' ? 'neu2' : 'neu', x = llista[k];
      opaca(nou, 1); opaca(F.davant, 0); if (F.i < 0) { ctx.pintaLlum(); }
      F.davant = nou; F.prep = null; F.i = k; E.clau = clau(k); ctx.oblidaNeu();
      dada.classList.add('gran');   // i no abans: el rètol que hi havia, tan gran, no hi cap
      dada.innerHTML = '<b>' + ctx.dataAny(x.d) + '</b><span>' + (x.km2 != null ? nf(x.km2) + '\u00a0km² ' + T.nevats + '<span class="n3-on">' + T.on + '</span><span class="n3-sep"> · </span>' : '') + '<span class="n3-font">' + (x.ara ? 'Sentinel-2' : ctx.fontDia(x)) + '</span></span>' + (x.ara && ctx.datesRegions() ? '<span class="n3-novist">' + ctx.datesRegions() + '</span>' : '') + ctx.noVist(x);
      B.rang.value = pos[k]; B.rang.setAttribute('aria-valuetext', ctx.dataAny(x.d) + (x.km2 != null ? ', ' + nf(x.km2) + '\u00a0km²' : ''));
      B.graf.querySelectorAll('i').forEach((q, i) => q.classList.toggle('ara', i === k)); B.nota.textContent = '';
      ctx.barraActiva(); if (!F.juga) { ctx.desaURL(); }
      // La memòria del telèfon: només les últimes imatges
      F.velles = F.velles.filter((c) => c !== E.clau).concat(E.clau); while (F.velles.length > 3) { const c = F.velles.shift(); if (c !== 'avui') { ctx.oblida(c); } }
    }
    async function ves(k) {
      F.dem = k; const torn = ++F.torn; B.nota.textContent = ''; if (k === F.i) { if (!F.juga) { detall(true); } return true; }
      detall(false);
      const lent = setTimeout(() => { if (torn === F.torn && viu()) { B.nota.textContent = T.carrega; } }, 900);
      try { while (!(await prepara(k)) && torn === F.torn && viu()) { if (F.prep && F.prep.k === k) { F.prep = null; } await espera(50); } }   // s'ha de tornar a preparar (sense la pausa, la pestanya es penjava)
      catch (e) { if (torn === F.torn && viu()) { para(); detall(true); F.prep = null; B.nota.textContent = T.ko; } return false; } finally { clearTimeout(lent); }
      if (torn !== F.torn || !viu()) { return false; }
      canvia(k); if (!F.juga) { detall(true); } return true;
    }
    async function juga() {
      F.juga = true; detall(false); B.icona('pausa');
      if (F.i < 0 || F.i >= llista.length - 1) { if (!(await ves(0))) { return; } }
      while (F.juga && F.i < llista.length - 1) {
        const torn = F.torn, k = F.i + 1;
        prepara(k).catch(() => {}); await espera(RITME);
        if (!F.juga || torn !== F.torn || !viu()) { return; }
        if (!(await ves(k))) { return; }
      }
      if (viu()) { para(true); }
    }
    function para(fi) { B.nota.textContent = ''; if (F.juga) { F.juga = false; F.torn++; detall(true); } B.icona(fi === true || F.i === llista.length - 1 ? 'torna' : 'play'); if (!F.tancat && F.i >= 0) { ctx.desaURL(); } }
    function tanca() { return F.tancat ? tancant : (tancant = treu()); }
    async function treu() {
      para(); F.torn++; F.prep = null; F.tancat = true; actiu = null; B.treu();
      // Es torna a la neu de l'última imatge: ningú no es queda mirant un dia vell sense saber-ho
      const vell = dada.innerHTML; ctx.llumFilm(false); ctx.triaAra();
      if (F.davant === 'neu2') {   // fins que no és sencera es continua veient el dia d'abans, i la data ho ha de dir
        const nou = dada.innerHTML, t0 = performance.now(); dada.innerHTML = vell;
        while (performance.now() - t0 < 6000 && (performance.now() - t0 < 150 || ctx.pendents('avui') || !mapa.isSourceLoaded('neu'))) { await espera(50); }
        if (dada.innerHTML === vell) { dada.innerHTML = nou; }
      }
      dada.classList.remove('gran');
      opaca('neu', 1); ctx.pintaLlum(); if (mapa.getLayer('neu2')) { mapa.removeLayer('neu2'); mapa.removeSource('neu2'); }
      detall(true); E.film = false; ctx.rotulLlum();   // ara sí que s'hi pot posar el gra: abans, tornaria a demanar la neu a mig canvi
      F.velles.forEach((c) => { if (c !== 'avui' && c !== E.clau) { ctx.oblida(c); } });
    }
    actiu = { tipus: 'hivern', para, tanca, ves: (k) => { para(); ves(k); }, llista, refes: () => { F.prep = null; mapa.getSource(F.davant).setTiles([ctx.urlNeu(E.clau)]); }, estat: () => ({ i: F.i, juga: F.juga, davant: F.davant }) };
    juga();
  }

  // =================== VOL SOBRE LA RUTA ===================
  async function vol(llancador) {
    if (actiu) { actiu.tanca(); }
    const torn = ++demanat; await tancant;
    await ctx.rutaAra();   // el gruix és el d'ara: la neu, la de l'última imatge
    if (torn !== demanat) { return; }
    if (actiu) { actiu.tanca(); await tancant; if (torn !== demanat) { return; } }
    const mapa = ctx.mapa(), ruta = ctx.ruta(); if (!ruta || ruta.m.length < 12) { return; }
    const m = ruta.m, n = m.length, metres = (n - 1) * PAS, ENRERE = MOBIL ? 1700 : 1500, AMUNT = MOBIL ? 800 : 660;
    const V = { s: 0, llest: false, juga: false, raf: 0, ant: 0, tancat: false, barreja: null, gx: null, gko: false, hud: 0, usuari: true };
    const SALT = Math.max(10, Math.round(n / 24));   // amb les animacions reduïdes: 24 salts per ruta
    const B = barra({ nom: T.vol, etiqueta: T.punt, max: n - 1, para, tanca, mida: perfil, clic: () => { if (!V.llest) { return; } if (reduit) { salta(); } else if (V.juga) { para(); } else { juga(); } },
      valor: (v) => { if (!V.llest) { B.rang.value = V.s; return; } para(); V.s = v; V.usuari = false; V.barreja = null; pinta(); } });
    B.nota.innerHTML = T.avis.replace('{bpa}', '<a href="' + URL_BPA + '" target="_blank" rel="noopener">' + T.bpa + '</a>').replace('{geo}', '<a href="' + URL_GEO + '" target="_blank" rel="noopener">' + T.geo + '</a>');
    const hud = document.createElement('div'); hud.className = 'n3-vol'; hud.setAttribute('translate', 'no');
    hud.innerHTML = '<div><span>' + T.alt + '</span><b></b><small></small></div><div><span>' + T.gruix + ' <em>BETA</em></span><b></b><small></small></div>';
    sobre.insertBefore(hud, dada);
    const [hAlt, hKm, hGx, hMarge] = [...hud.querySelectorAll('b, small')];
    const el = document.createElement('div'); el.className = 'n3-vol-punt';
    const marca = new ml.Marker({ element: el, opacityWhenCovered: '0.35' }).setLngLat([m[0].lon, m[0].lat]).addTo(mapa); el.setAttribute('aria-hidden', 'true'); el.removeAttribute('tabindex');

    // Perfil de la ruta amb els colors de la neu, a la barra
    function perfil() {
      const W = B.graf.offsetWidth, H = B.graf.offsetHeight; if (!W) { return; }
      const dpr = Math.min(devicePixelRatio || 1, 3), cv = document.createElement('canvas'), alts = m.map((p) => p.alt).filter((a) => a != null); cv.width = W * dpr; cv.height = H * dpr;
      const cx = cv.getContext('2d'), a0 = Math.min(...alts), a1 = Math.max(a0 + 50, ...alts); cx.scale(dpr, dpr);
      const X = (i) => 8 + (W - 16) * i / (n - 1), Y = (a) => H - 5 - (H - 7) * (a - a0) / (a1 - a0);
      for (let i = 1; i < n; i++) {
        if (m[i].alt == null || m[i - 1].alt == null) { continue; }
        cx.fillStyle = ctx.COL_NEU[m[i].neu] || ctx.COL_NEU.fora; cx.beginPath(); cx.moveTo(X(i - 1) - 0.3, H); cx.lineTo(X(i - 1) - 0.3, Y(m[i - 1].alt)); cx.lineTo(X(i) + 0.3, Y(m[i].alt)); cx.lineTo(X(i) + 0.3, H); cx.fill();
      }
      cx.strokeStyle = '#fff'; cx.lineWidth = 1.2; cx.beginPath(); let ini = true;
      m.forEach((p, i) => { if (p.alt == null) { ini = true; return; } if (ini) { cx.moveTo(X(i), Y(p.alt)); ini = false; } else { cx.lineTo(X(i), Y(p.alt)); } }); cx.stroke();
      B.graf.replaceChildren(cv);
    }
    const km = (i) => nf(i * PAS / 1000, 1), r5 = (x) => Math.round(x / 5) * 5;
    function xifres() {
      const i = Math.round(V.s), p = m[i], g = V.gx && V.gx.s[i], tram = Math.round(i / 10);
      if (tram !== V.tram) { V.tram = tram; ctx.dataDe(p); }   // la data de la imatge del lloc on passa, cada 250 m
      hAlt.textContent = p.alt == null ? '–' : nf(Math.round(p.alt / 10) * 10) + '\u00a0m'; hKm.textContent = posa(T.de, km(V.s), km(n - 1));
      let t, mg = '';
      if (V.gko) { t = '–'; mg = T.gko; } else if (!V.gx) { t = '–'; mg = T.calc; } else if (V.gx.fora[i]) { t = '–'; mg = T.fora; } else if (g == null) { t = '–'; mg = T.sensedada; } else { t = textGruix(g, p.neu, T); }
      if (t !== '–' && g >= 1) { const q = V.gx.interval(i, g); mg = posa(T.entre, r5(q.p10), r5(q.p90)); }
      hGx.textContent = t; hMarge.textContent = mg;
      B.rang.value = i; B.rang.setAttribute('aria-valuetext', hKm.textContent + ', ' + hAlt.textContent + ', ' + T.gruix.toLowerCase() + ': ' + (t === '–' ? mg : t));
    }
    // El mateix càlcul que el planificador de rutes (gruix.js), en mitjanes de 250 m: el model no dona més detall. Només on el
    // mapa de gruix en pinta: el Pirineu català i Andorra
    Promise.all([ctx.gruixRuta(m), ctx.zones(m)]).then(([x, z]) => {
      const s = x.g.map((v, i) => { if (v == null || !z[i]) { return null; } let a = 0, k = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n - 1, i + 5); j++) { if (x.g[j] != null && z[j]) { a += x.g[j]; k++; } } return a / k; });
      V.gx = { s, fora: z.map((q) => !q), interval: x.interval };
      // Punts que a la imatge no tenien neu i ara sí: com al planificador, es diu, perquè al mapa el terra s'hi veu pelat
      if (!x.vella && m.some((p, i) => p.neu === 'sense' && z[i] && x.g[i] >= 1)) { B.nota.insertAdjacentText('beforeend', ' ' + T.nova); }
    }).catch((e) => { console.warn('gruix del vol', e); V.gko = true; }).then(() => { if (!V.tancat) { xifres(); } });

    const C = cami(m, ENRERE), aLL = (x, y) => ({ lon: m[0].lon + x / C.kx, lat: m[0].lat + y / C.ky });
    let zc = C.z.map((z) => z + AMUNT);
    // Si l'usuari mou el mapa, el vol s'atura i la càmera és seva; en reprendre'l, hi torna
    const deixa = () => { if (V.tancat) { return; } para(); V.usuari = true; mapa.setCenterClampedToGround(true); };
    const gest = (e) => { if (e.originalEvent) { deixa(); } }, GESTOS = ['movestart', 'dragstart', 'rotatestart', 'pitchstart', 'zoomstart', 'wheel'];
    GESTOS.forEach((x) => mapa.on(x, gest));
    B.icona(reduit ? 'seg' : 'play'); B.obre(llancador); perfil(); xifres();
    actiu = { tipus: 'vol', para, tanca, deixa, relleu: () => { if (V.llest && !V.juga && !V.usuari) { pinta(); } }, estat: () => ({ s: V.s, n, juga: V.juga, gx: !!V.gx, gko: V.gko, llest: V.llest }) };
    // El terreny entre la càmera i la ruta, una mostra cada 100 m
    const idx = []; for (let i = 0; i < n; i += 4) { idx.push(i); }
    const pts = idx.flatMap((i) => FRACCIONS.map((f) => aLL(C.cx[i] + (C.x[i] - C.cx[i]) * f, C.cy[i] + (C.y[i] - C.cy[i]) * f)));
    try { const r = await ctx.demanaPerfil(pts, 'avui'); zc = altura(C, m.map((_, i) => { const k = Math.min(idx.length - 1, Math.round(i / 4)) * FRACCIONS.length; return FRACCIONS.map((_, f) => r[k + f].alt); }), AMUNT); } catch (e) { /* sense relleu: l'altura fixa */ }
    if (V.tancat) { return; }
    V.llest = true;

    const entre = (a, s) => { const i = Math.min(n - 1, Math.floor(s)), f = s - i; return f ? a[i] + (a[i + 1] - a[i]) * f : a[i]; };
    function vista(s) {
      const q = mapa.getTerrain(), ex = (q && q.exaggeration) || 1, de = aLL(entre(C.cx, s), entre(C.cy, s)), a = aLL(entre(C.x, s), entre(C.y, s));
      const o = mapa.calculateCameraOptionsFromTo(new ml.LngLat(de.lon, de.lat), entre(zc, s) * ex, new ml.LngLat(a.lon, a.lat), entre(C.z, s) * ex);
      return { lng: a.lon, lat: a.lat, elevation: o.elevation, zoom: Math.min(o.zoom, mapa.getMaxZoom()), pitch: Math.min(o.pitch, 74), bearing: o.bearing };
    }
    const lerp = (a, b, f) => a + (b - a) * f;
    // Posa la càmera i les xifres al punt V.s. V.barreja: d'on ve la càmera, per arribar-hi sense cap salt
    function pinta(ara) {
      let c = vista(V.s);
      if (V.barreja) {
        const t = Math.min(1, ((ara || performance.now()) - V.barreja.t0) / V.barreja.ms), f = t * t * (3 - 2 * t), b = V.barreja.de, g = ((c.bearing - b.bearing + 540) % 360) - 180;
        c = { lng: lerp(b.lng, c.lng, f), lat: lerp(b.lat, c.lat, f), elevation: lerp(b.elevation, c.elevation, f), zoom: lerp(b.zoom, c.zoom, f), pitch: lerp(b.pitch, c.pitch, f), bearing: b.bearing + g * f };
        if (t >= 1) { V.barreja = null; }
      }
      mapa.setCenterClampedToGround(false);
      mapa.jumpTo({ center: [c.lng, c.lat], elevation: c.elevation, zoom: c.zoom, pitch: c.pitch, bearing: c.bearing });
      const i = Math.min(n - 2, Math.floor(V.s)), f = V.s - i; marca.setLngLat([lerp(m[i].lon, m[i + 1].lon, f), lerp(m[i].lat, m[i + 1].lat, f)]);
      const t = performance.now(); if (!V.juga || t - V.hud > 160) { V.hud = t; xifres(); }   // les xifres, unes sis vegades per segon: que es puguin llegir
    }
    function pas(ara) {
      if (!V.juga) { return; }
      const dt = V.ant ? Math.min(100, ara - V.ant) / 1000 : 0; V.ant = ara;
      if (!V.barreja) { V.s = Math.min(n - 1, V.s + dt * C.v / PAS); }
      pinta(ara);
      if (V.s >= n - 1) { para(); return; }
      V.raf = requestAnimationFrame(pas);
    }
    function desDAqui(ms) { const c = mapa.getCenter(); V.barreja = { t0: performance.now(), ms, de: { lng: c.lng, lat: c.lat, elevation: mapa.getCenterElevation(), zoom: mapa.getZoom(), pitch: mapa.getPitch(), bearing: mapa.getBearing() } }; V.usuari = false; }
    function juga() {
      if (V.s >= n - 1) { V.s = 0; V.usuari = true; }
      mapa.stop(); if (V.usuari) { desDAqui(2200); }
      V.juga = E.vola = true; V.ant = 0; B.icona('pausa'); V.raf = requestAnimationFrame(pas);
    }
    function para() {
      cancelAnimationFrame(V.raf); if (V.juga) { V.juga = E.vola = false; if (V.barreja) { V.barreja = null; V.usuari = true; } xifres(); ctx.desaURL(); }
      B.icona(reduit ? (V.s >= n - 1 ? 'torna' : 'seg') : V.s >= n - 1 ? 'torna' : 'play');
    }
    function salta() { V.s = V.s >= n - 1 ? 0 : Math.min(n - 1, V.s + SALT); pinta(); para(); }
    async function tanca() {
      if (V.tancat) { return; } para(); V.tancat = true; actiu = null; GESTOS.forEach((x) => mapa.off(x, gest));
      marca.remove(); hud.remove(); B.treu(); mapa.setCenterClampedToGround(true); ctx.desaURL();
    }
    if (reduit) { pinta(); } else { juga(); }
  }
  return { hivern, vol, actiu: () => actiu, para: () => { if (actiu) { actiu.para(); } }, tanca: () => (actiu ? actiu.tanca() : tancant) };
}
