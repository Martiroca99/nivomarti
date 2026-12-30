// El que hi ha a sobre del mapa 3D (neu3d.html): panells de les eines, barra de dates, llegenda, hora de la llum i cercador.
// El mapa i les dades són a neu3d.js; aquí, només com es mostren i com s'hi interactua. L'estil és al <style> «L'escena» de neu3d.html
const $ = (id) => document.getElementById(id);
export const PETIT = matchMedia('(max-width: 700px), (max-height: 500px)');   // la mateixa mida que al <style>

// ---------- Panells: cada eina obre el seu, un alhora ----------
// Amb Esc o la creu es tanca i el focus torna al seu botó. A les pantalles petites, les dates i la vista també surten d'una eina
export function creaPanells(escena, enObrir) {
  const botons = [...escena.querySelectorAll('.n3-eina[aria-controls]')], cos = (b) => $(b.getAttribute('aria-controls')), esPanell = (b) => cos(b).classList.contains('n3-panell');
  const F = $('n3-p-fitxa'), dins = F.querySelector('.n3-fitxa-cos');
  const marca = (b, si) => { b.setAttribute('aria-expanded', si); if (esPanell(b)) { cos(b).hidden = !si; } else { cos(b).classList.toggle('obert', si); } };
  let obert = null, fi = null, treuCapa = null;
  const P = {
    obert: () => (obert ? cos(obert).id : null),
    tanca(torna) {
      const b = obert, f = !F.hidden; obert = null; P.fitxa.tanca(); if (treuCapa) { const q = treuCapa; treuCapa = null; q(); }
      if (b) { marca(b, false); }
      if (torna && (b || f)) { (b || escena.querySelector('canvas.maplibregl-canvas') || escena).focus({ preventScroll: true }); }
    },
    obre(id) {
      const b = botons.find((x) => x.getAttribute('aria-controls') === id); if (!b || b === obert) { return; }
      P.tanca(); obert = b; marca(b, true); if (PETIT.matches && window.fullApp && window.fullApp.capa) { treuCapa = window.fullApp.capa(() => { treuCapa = null; P.tanca(); }); }
      const el = cos(b); el.scrollTop = 0; el.tabIndex = -1; el.focus({ preventScroll: true });
      if (enObrir) { enObrir(id); }
    },
    // La fitxa d'un cim, un refugi, una estació, una webcam o un punt: el mateix panell, sense eina. No tapa la muntanya que s'ha triat
    // (era un globus clavat al mapa, just al davant). Mateixa crida que els fulls del mòbil (comu.js, fullApp)
    fitxa: {
      obre(el, { titol, enTancar }) { P.tanca(); F.setAttribute('aria-label', titol); dins.replaceChildren(el); F.hidden = false; F.scrollTop = 0; fi = enTancar; },
      tanca() { if (F.hidden) { return; } F.hidden = true; dins.replaceChildren(); const f = fi; fi = null; if (f) { f(); } }
    }
  };
  botons.forEach((b) => b.addEventListener('click', () => { if (obert === b) { P.tanca(); } else { P.obre(b.getAttribute('aria-controls')); } }));
  escena.querySelectorAll('.n3-tanca').forEach((x) => x.addEventListener('click', () => P.tanca(true)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (obert || !F.hidden) && !e.defaultPrevented) { e.preventDefault(); P.tanca(true); } });
  PETIT.addEventListener('change', () => { if (obert && !esPanell(obert)) { P.tanca(); } });   // en gran, les dates i la vista hi són sempre
  return P;
}

// ---------- Barra de dates ----------
// Amb molts dies, només el triat duu la xifra (i el que s'assenyala). --n3-peu és el que ocupa la barra: el que va a sobre s'hi recolza
export function vigilaBarra(escena) {
  const dates = $('n3-dates'), barres = $('n3-barres'), vista = $('n3-controls');
  const mira = () => {
    const n = barres.childElementCount, w = barres.clientWidth / Math.max(1, n), gran = !PETIT.matches;
    dates.classList.toggle('plena', n > 0);
    barres.classList.toggle('dens', gran && w < 66); barres.classList.toggle('mdens', gran && w < 44);
    escena.classList.toggle('solta', gran && dates.offsetWidth + vista.offsetWidth + 80 < escena.clientWidth);   // els vessants caben al costat de la barra
    if (gran && dates.offsetHeight) { escena.style.setProperty('--n3-peu', dates.offsetHeight + 12 + 'px'); } else { escena.style.removeProperty('--n3-peu'); }
  };
  const mida = new ResizeObserver(mira); [dates, barres, vista, escena].forEach((x) => mida.observe(x));
  new MutationObserver(mira).observe(barres, { childList: true });
}

// ---------- Llegenda ----------
// Si el mapa pinta dades amb colors, la llegenda es veu sempre a sobre del mapa; si no, és al panell de les capes
export function posaClau(dades) {
  const clau = $('n3-clau'), cos = $('n3-clau-panell');
  if (dades) { clau.prepend(cos); } else { $('n3-est-llegenda').before(cos); }
  clau.hidden = !dades;
}
// Les notes llargues (la llegenda al mòbil, la comparació) surten resumides; el botó les desplega
export function creaNotes(escena) { escena.querySelectorAll('.n3-mes').forEach((b) => b.addEventListener('click', () => b.setAttribute('aria-expanded', b.parentNode.classList.toggle('sencera')))); }

// ---------- L'hora de la llum ----------
// La franja és el dia d'avui: el cel de cada hora i el camí del sol. llumA(minuts) → { h, cel, horitzo }; tria(minuts) quan es deixa anar
export function creaLlum({ llumA, tria, T, migdia }) {
  const pista = $('n3-llum-tria'), cv = $('n3-llum-dia'), hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  function dibuixa() {
    const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 3); if (!W) { return; }
    cv.width = Math.round(W * d); cv.height = Math.round(H * d);
    const cx = cv.getContext('2d'), X = (m) => 10 + m / 1440 * (W - 20), terra = H * 0.7, Y = (h) => terra - h * (terra - 7) / Math.max(20, max);   // 10: mig dit del control
    const l = []; let max = 0; for (let m = 0; m <= 1440; m += 10) { const x = llumA(Math.min(m, 1435)); l.push([m, x]); max = Math.max(max, x.h); }
    cx.scale(d, d);
    l.forEach(([m, x], i) => {
      const g = cx.createLinearGradient(0, 0, 0, terra); g.addColorStop(0, x.cel); g.addColorStop(1, x.horitzo); cx.fillStyle = g;
      const a = i ? X(m - 5) : 0, b = i < l.length - 1 ? X(m + 5) : W; cx.fillRect(a, 0, b - a + 0.6, H);
    });
    cx.fillStyle = 'rgba(9,20,38,.62)'; cx.fillRect(0, terra, W, H - terra);
    [['rgba(255,255,255,.4)', () => true], ['#ffd43b', (h) => h > 0]].forEach(([color, val]) => {
      cx.strokeStyle = color; cx.lineWidth = 1.6; cx.beginPath(); let dins = false;
      l.forEach(([m, x]) => { if (!val(x.h) || Y(x.h) > H) { dins = false; return; } if (dins) { cx.lineTo(X(m), Y(x.h)); } else { cx.moveTo(X(m), Y(x.h)); } dins = true; }); cx.stroke();
    });
    cx.fillStyle = '#dbe7f6'; cx.font = '10.5px system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    [6, 12, 18].forEach((h) => cx.fillText(h + '\u00a0h', X(h * 60), (terra + H) / 2 + 0.5));
  }
  pista.addEventListener('input', () => { $('n3-llum-hora').textContent = hhmm(Number(pista.value)); $('n3-llum-moment').textContent = llumA(Number(pista.value)).moment; });
  pista.addEventListener('change', () => tria(hhmm(Number(pista.value))));
  $('n3-llum-migdia').addEventListener('click', () => tria(migdia));
  $('n3-llum-real').addEventListener('click', () => tria('ara'));
  return {
    dibuixa,
    // e: { hora, moment, real (és la d'ara), auto (l'ha posat el mapa perquè el sol és massa baix), atura (durant el moviment) }
    posa(e) {
      const p = e.hora.split(':').map(Number); pista.value = p[0] * 60 + p[1]; pista.setAttribute('aria-valuetext', e.hora + ', ' + e.moment);
      $('n3-llum-hora').textContent = e.hora; $('n3-llum-moment').textContent = e.moment; $('n3-llum-eina').textContent = e.hora;
      $('n3-llum-real').setAttribute('aria-pressed', e.real); $('n3-llum-migdia').setAttribute('aria-pressed', !e.real && e.hora === migdia);
      $('n3-llum-nota').textContent = e.auto ? T.auto : T.nota;
      [pista, $('n3-llum-real'), $('n3-llum-migdia')].forEach((x) => { x.disabled = e.atura; });
    }
  };
}

// ---------- Cercador ----------
const TXT = {
  ca: { refugi: 'refugi', estacio: 'estació d\'esquí', poble: 'poble', coll: 'coll', vall: 'vall', estany: 'estany', paratge: 'paratge', coord: 'coordenades', cap: 'No hi ha cap lloc amb aquest nom. Prova-ho només amb el nom propi: «Aneto», «Amitges».', fora: 'Aquest punt queda fora del mapa.', carrega: 'Carregant els llocs…', ko: 'Ara no s\'ha pogut baixar tota la llista de llocs. Torna-ho a provar.', n: '{n} resultats' },
  es: { refugi: 'refugio', estacio: 'estación de esquí', poble: 'pueblo', coll: 'collado', vall: 'valle', estany: 'lago', paratge: 'paraje', coord: 'coordenadas', cap: 'No hay ningún lugar con este nombre. Prueba solo con el nombre propio: «Aneto», «Amitges».', fora: 'Este punto queda fuera del mapa.', carrega: 'Cargando los lugares…', ko: 'Ahora no se ha podido descargar toda la lista de lugares. Vuelve a probarlo.', n: '{n} resultados' },
  en: { refugi: 'hut', estacio: 'ski resort', poble: 'village', coll: 'pass', vall: 'valley', estany: 'lake', paratge: 'place', coord: 'coordinates', cap: 'No place with that name. Try just the proper name: “Aneto”, “Amitges”.', fora: 'That point is outside the map.', carrega: 'Loading the places…', ko: 'The full list of places could not be loaded just now. Please try again.', n: '{n} results' }
};
export const norma = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f·]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Paraules que no diuen quin lloc és: els articles no compten mai, i les genèriques només si amb elles es troba alguna cosa
const BUIDES = new Set(['de', 'd', 'del', 'dels', 'des', 'du', 'la', 'le', 'el', 'l', 'les', 'els', 'los', 'las', 'era', 'eth', 'i', 'y', 'et', 'the', 'of']);
const GENERIQUES = new Set(['pic', 'pica', 'pico', 'pique', 'puig', 'tuc', 'tuca', 'tuqueta', 'mont', 'monte', 'punta', 'pointe', 'cim', 'cima', 'peak', 'refugi', 'refugio', 'refuge', 'hut', 'vall', 'valle', 'vallee', 'val', 'valley', 'coll', 'collado', 'col', 'port', 'puerto', 'estany', 'lac', 'lago', 'ibon', 'lake', 'poble', 'pueblo', 'village', 'estacio', 'estacion', 'station', 'esqui', 'ski']);
// Iguals tret d'una lletra (canviada, de més o de menys)
export function aUnaLletra(a, b) {
  if (Math.abs(a.length - b.length) > 1) { return false; }
  let i = 0; while (i < a.length && a[i] === b[i]) { i++; }
  const d = a.length - b.length; return a.slice(i + (d >= 0 ? 1 : 0)) === b.slice(i + (d <= 0 ? 1 : 0));
}
// Els millors llocs per a un text. Cada paraula ha de començar alguna paraula del nom (o d'un altre nom del mateix lloc)
export function busca(llista, text, max = 8) {
  const q = norma(text), totes = q.split(' ').filter((w) => w && !BUIDES.has(w)); if (!totes.length) { return []; }
  const mira = (paraules, val) => {
    const l = [], net = paraules.join(' ');
    for (const x of llista) {
      let p = x.pes || 0, bo = true;
      for (const w of paraules) { const r = val(x, w); if (!r) { bo = false; break; } p += r; }
      if (bo) { l.push([p + (x.n.includes(q) || x.c === net ? 60 : x.c.startsWith(net) ? 25 : 0), x]); }
    }
    return l.sort((a, b) => b[0] - a[0] || a[1].nom.length - b[1].nom.length || a[1].nom.localeCompare(b[1].nom)).slice(0, max).map((x) => x[1]);
  };
  const comenca = (x, w) => { const i = x.t.indexOf(' ' + w); return i < 0 ? 0 : x.t[i + w.length + 1] === ' ' ? 7 : 1; };
  const propies = totes.filter((w) => !GENERIQUES.has(w)), fines = propies.length ? propies : totes;
  let l = mira(totes, comenca); if (!l.length && propies.length) { l = mira(propies, comenca); }
  if (!l.length) { const junt = fines.join(''); if (junt.length > 4) { l = mira([junt], (x, w) => (x.j.includes(w) ? 1 : 0)); } }   // «montperdut»
  if (!l.length && fines.every((w) => w.length > 3)) { l = mira(fines, (x, w) => (x.t.split(' ').some((p) => aUnaLletra(p, w) || (p.length > w.length && aUnaLletra(p.slice(0, w.length), w))) ? 1 : 0)); }   // una lletra equivocada
  return l;
}
// Prepara un lloc per buscar-lo: n, el nom i els altres noms; c, sense paraules genèriques ni articles; t, tots els noms; j, tot junt
export function apunta(x) {
  const n = norma(x.nom), net = (s) => s.split(' ').filter((w) => !BUIDES.has(w) && !GENERIQUES.has(w)).join(' ') || s, t = [n].concat((x.alies || []).map(norma));
  x.n = t; x.c = net(n); x.t = ' ' + t.join(' ') + ' ';
  x.j = t.map((s) => s.replace(/ /g, '') + ' ' + s.split(' ').filter((w) => !BUIDES.has(w)).join('')).join(' ');   // «montperdut», «picadestats»
  return x;
}
// «42,6311 0,6567», «42.6311, 0.6567» o «42.6311 N 0.6567 E»
export function coordenades(s) {
  const m = /^\s*([+-]?\d{1,2}[.,]\d+)\s*°?\s*[Nn]?\s*[,;\s]\s*([+-]?\d{1,3}(?:[.,]\d+)?)\s*°?\s*([EeOoWw])?\s*$/.exec(s); if (!m) { return null; }
  const v = (x) => Number(x.replace(',', '.')), lon = v(m[2]) * (/[oOwW]/.test(m[3] || '') ? -1 : 1);
  return { lat: v(m[1]), lon };
}
// grups: [{ nom, llocs }], el que surt sense haver escrit res. llocs(): promesa de tots. tria(lloc). dins(lat, lon): és al mapa
export function creaCercador({ LANG, grups, llocs, tria, dins, nf, pobleDe }) {
  const T = TXT[LANG] || TXT.ca, camp = $('n3-busca'), llista = $('n3-busca-llista'), treu = $('n3-busca-x'), viu = document.createElement('span');
  viu.className = 'n3-busca-viu'; viu.setAttribute('role', 'status'); camp.parentNode.append(viu);
  let tots = null, opcions = [], act = -1, espera = false;   // espera: s'ha premut Enter abans que arribin els llocs
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const detall = (x) => [x.oficial && x.oficial !== x.nom ? esc(x.oficial) : '', x.mena && x.mena !== 'cim' ? T[x.mena] : '', x.alt ? nf(x.alt) + '\u00a0m' : '', x.repetit ? esc(pobleDe(x)) : ''].filter(Boolean).join(' · ');
  const opcio = (x) => { opcions.push(x); const i = opcions.length - 1, d = detall(x); return '<div class="n3-busca-op" role="option" id="n3-op-' + i + '" data-i="' + i + '" aria-selected="false"><span>' + esc(x.nom) + '</span>' + (d ? '<small>' + d + '</small>' : '') + '</div>'; };
  const avis = (s) => '<div class="n3-busca-res" role="option" aria-disabled="true" aria-selected="false">' + s + '</div>';
  function marca(i, mou) {
    act = i; llista.querySelectorAll('.n3-busca-op').forEach((o, k) => { o.setAttribute('aria-selected', k === i); if (k === i && mou) { o.scrollIntoView({ block: 'nearest' }); } });
    if (i < 0) { camp.removeAttribute('aria-activedescendant'); } else { camp.setAttribute('aria-activedescendant', 'n3-op-' + i); }
  }
  function alcada() { const v = window.visualViewport, y = camp.getBoundingClientRect().bottom - (v ? v.offsetTop : 0); llista.style.setProperty('--n3-llista', Math.max(150, (v ? v.height : innerHeight) - y - 18) + 'px'); }
  function tanca() { llista.hidden = true; camp.setAttribute('aria-expanded', 'false'); marca(-1); }
  function pinta() {
    const s = camp.value; opcions = []; treu.hidden = !s; alcada();
    if (!s.trim()) {
      llista.innerHTML = grups.map((g) => '<div role="group" aria-label="' + esc(g.nom) + '">' + (g.titol === false ? '' : '<p aria-hidden="true">' + esc(g.nom) + '</p>') + g.llocs.map(opcio).join('') + '</div>').join('');
      viu.textContent = '';
    } else {
      const c = coordenades(s), l = c ? (dins(c.lat, c.lon) ? [{ nom: nf(c.lat, 4) + ', ' + nf(c.lon, 4), lat: c.lat, lon: c.lon, mena: 'coord' }] : []) : tots ? busca(tots, s) : [];
      l.forEach((x) => { x.repetit = !!pobleDe && x.mena !== 'coord' && l.some((y) => y !== x && y.mena === x.mena && y.nom === x.nom); });
      const m = c ? T.fora : !tots ? T.carrega : tots.falta ? T.ko : T.cap; llista.innerHTML = l.length ? l.map(opcio).join('') : avis(m); viu.textContent = l.length ? T.n.replace('{n}', l.length) : m;
    }
    llista.hidden = false; camp.setAttribute('aria-expanded', 'true'); llista.scrollTop = 0; marca(s.trim() && opcions.length ? 0 : -1);
  }
  function posa(x) { if (!x) { return; } camp.value = ''; treu.hidden = true; tanca(); camp.blur(); tria(x); }
  let demanant = false;
  const demana = () => {
    if ((tots && !tots.falta) || demanant) { return; } demanant = true;
    llocs().then((l) => { demanant = false; tots = l; if (!llista.hidden && camp.value.trim()) { pinta(); if (espera && act >= 0) { posa(opcions[act]); } } espera = false; }, () => { demanant = false; });
  };
  camp.addEventListener('focus', () => { demana(); pinta(); });
  camp.addEventListener('click', () => { if (llista.hidden) { pinta(); } });
  camp.addEventListener('input', () => { espera = false; demana(); pinta(); });
  camp.addEventListener('blur', tanca);
  camp.addEventListener('keydown', (e) => {
    if (e.isComposing) { return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (llista.hidden) { pinta(); return; } const n = opcions.length; if (n) { marca((act + (e.key === 'ArrowDown' ? 1 : act < 0 ? 0 : -1) + n) % n, true); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (!llista.hidden && act >= 0) { posa(opcions[act]); } else if (!tots && camp.value.trim()) { espera = true; } }
    else if (e.key === 'Escape' && (!llista.hidden || camp.value)) { e.preventDefault(); e.stopPropagation(); if (camp.value) { camp.value = ''; pinta(); } else { tanca(); } }
  });
  // El camp no perd el focus en prémer la llista: si no, es tancaria abans del clic
  llista.addEventListener('mousedown', (e) => e.preventDefault());
  llista.addEventListener('click', (e) => { const o = e.target.closest('.n3-busca-op'); if (o) { posa(opcions[Number(o.dataset.i)]); } });
  treu.addEventListener('mousedown', (e) => e.preventDefault());
  treu.addEventListener('click', () => { camp.value = ''; camp.focus(); pinta(); });
  if (window.visualViewport) { window.visualViewport.addEventListener('resize', () => { if (!llista.hidden) { alcada(); } }); }
}
