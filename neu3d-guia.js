// Només presentació. Llegeix el mapa existent i reutilitza els textos traduïts de la pàgina.
export function guia(mapa) {
  const id = s => document.getElementById(s);
  const esc = id('mapa3d'), info = id('neu3d'), peu = document.querySelector('footer');
  const cap = document.querySelector('body > header'), data = id('n3-data');
  if (!esc || !info || !peu || !cap || !data || id('n3-estat') || !window.HTMLDialogElement) return;
  const lang = document.documentElement.lang.slice(0, 2);
  const [nom, titol, tanca, fonts, centre, cursor, escala] = ({
    ca: ['Informació','Guia del visor','Tanca','Fonts i crèdits','Centre del mapa','Cursor','Escala aproximada al centre'],
    es: ['Información','Guía del visor','Cerrar','Fuentes y créditos','Centro del mapa','Cursor','Escala aproximada en el centro'],
    en: ['Info','Map guide','Close','Sources and credits','Map centre','Pointer','Approximate scale at the centre']
  })[lang] || [];
  if (!nom) return;
  const css = document.createElement('style');
  css.textContent = `
  @media screen {
    body.n3-visor #contingut{margin:0;padding:0;max-width:none;width:100%}
    body.n3-visor #mapa3d:not(:fullscreen):not(.maplibregl-pseudo-fullscreen){
      height:calc(100vh - var(--n3-reserva));height:calc(100dvh - var(--n3-reserva));min-height:180px}
    #n3-estat{display:flex;align-items:center;justify-content:space-between;gap:14px;box-sizing:border-box;
      min-height:46px;padding:3px max(14px,env(safe-area-inset-right)) 3px max(14px,env(safe-area-inset-left));
      background:#08182e;color:#eef6ff;border-top:1px solid #40566f;font:500 14px/1.3 system-ui;
      white-space:nowrap;font-variant-numeric:tabular-nums}
    #n3-estat span{min-width:0;overflow:hidden;text-overflow:ellipsis}
    #n3-pos{min-width:24ch!important}
    #n3-escala{flex:none;text-align:center;border:solid #bad9f7;border-width:0 1px 2px;padding-bottom:2px;font-size:12px}
    #n3-estat .n3-credit{font-size:12px;color:#c9dcf4}
    #n3-estat button,#n3-guia button.n3-sortir{background:#b4dfff;color:#09213a;font:600 14px system-ui;
      border:0;border-radius:20px;min-height:36px;padding:0 14px;cursor:pointer;flex:none}
    #n3-estat button:hover,#n3-guia button.n3-sortir:hover{background:white}
    #n3-estat button:focus-visible,#n3-guia :focus-visible{outline:3px solid #ffda7c;outline-offset:2px}
    #n3-guia{position:fixed;inset:auto max(12px,env(safe-area-inset-right)) calc(var(--n3-baix,0px) + 56px) auto;
      margin:0;width:min(410px,calc(100vw - 24px));max-width:none;box-sizing:border-box;padding:0 18px 16px;
      max-height:calc(100dvh - var(--n3-reserva) - 24px);overflow:auto;overscroll-behavior:contain;
      border:1px solid #526b87;border-radius:16px;background:#091a31;color:#f5f9ff;color-scheme:dark;
      box-shadow:0 12px 48px #0005;font:15px/1.5 system-ui;--text:#f5f9ff;--suau:#ccdaee;--neu-text:#a6d9ff}
    #n3-guia::backdrop{background:#04112126}
    #n3-guia .n3-cap-guia{display:flex;position:sticky;top:0;align-items:center;justify-content:space-between;
      background:#091a31;z-index:2;padding:12px 0;border-bottom:1px solid #425973;font-size:1.28rem}
    #n3-guia button.n3-sortir{width:40px;height:40px;padding:0;font-size:24px}
    #n3-guia #neu3d,#n3-guia details,#n3-guia footer{box-sizing:border-box;width:auto;max-width:none;min-height:0;
      padding:0;margin:0;border:none;border-radius:0;background:none;color:inherit;box-shadow:none;text-align:left;opacity:1;transform:none}
    #n3-guia :is(p,li,ul,footer){font-size:.92rem;line-height:1.5;color:#d9e7fa;text-align:left;overflow-wrap:anywhere}
    #n3-guia ul{padding-left:18px}
    #n3-guia li{margin:9px 0}
    #n3-guia a{color:#acdbff;text-decoration:underline}
    #n3-guia details>summary{display:list-item;cursor:pointer;padding:14px 0;border-top:1px solid #39516a;
      color:#e4f2ff;background:none;font-size:1rem;font-weight:600;list-style:inside disclosure-closed}
    #n3-guia details[open]>summary{list-style-type:disclosure-open}
    #n3-guia summary::before,#n3-guia summary::after,#n3-guia footer::before,#n3-guia footer::after,#n3-guia .visites{display:none}
    @media(max-width:940px){#n3-estat .n3-credit{display:none}}
    @media(max-width:760px){#n3-escala{display:none}}
    @media(max-width:620px){
      #n3-estat{font-size:12px;gap:6px;padding-inline:8px;min-height:48px}
      #n3-estat button{min-height:44px;padding-inline:10px;font-size:13px}
      #n3-pos{min-width:0!important;flex:1}
      #n3-dia-estat{display:none}
    }
    @media(max-height:500px){
      #n3-guia{inset:8px 8px auto auto;max-height:calc(100dvh - 16px)}
    }
  }
  @media print{#n3-estat,#n3-guia{display:none}}
  `;
  const barra = document.createElement('div');
  barra.id = 'n3-estat';
  barra.innerHTML = `<span id="n3-pos" translate="no"></span><span id="n3-alt" translate="no"></span>
    <span id="n3-escala" title="${escala}"></span><span id="n3-dia-estat"></span>
    <span class="n3-credit">© ICGC · Copernicus</span>
    <button type="button" aria-haspopup="dialog" aria-controls="n3-guia">ⓘ ${nom}</button>`;
  const guia = document.createElement('dialog');
  guia.id = 'n3-guia';
  guia.setAttribute('aria-labelledby','n3-guia-nom');
  guia.innerHTML = `<div class="n3-cap-guia"><strong id="n3-guia-nom">${titol}</strong>
    <button type="button" autofocus class="n3-sortir" aria-label="${tanca}">×</button></div>
    <details><summary>${fonts}</summary></details>`;
  const credits = guia.querySelector('details'), obre = barra.querySelector('button');
  document.head.append(css);
  document.body.append(guia);
  guia.insertBefore(info, credits);
  credits.append(peu);
  esc.after(barra);
  obre.onclick = () => { guia.showModal(); guia.scrollTop = 0; };
  guia.querySelector('button').onclick = () => guia.close();
  guia.addEventListener('click', e => {
    const r = guia.getBoundingClientRect();
    if (e.target === guia && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) guia.close();
  });
  const ajusta = () => {
    const baix = document.querySelector('.barra-app')?.offsetHeight || 0;
    document.body.style.setProperty('--n3-baix', baix + 'px');
    document.body.style.setProperty('--n3-reserva', cap.offsetHeight + barra.offsetHeight + baix + 'px');
  };
  document.body.classList.add('n3-visor');
  ajusta();
  const mida = new ResizeObserver(ajusta);
  [cap, barra, document.querySelector('.barra-app')].filter(Boolean).forEach(el => mida.observe(el));
  window.addEventListener('resize', ajusta);

  // La data pot ser un interval regional o una imatge històrica. Mai pressuposem la data d'avui.
  function dia() {
    const text = data.querySelector('.n3-data-lloc, b[translate="no"]')?.textContent || '';
    const valor = esc.matches('.n3-cmp-on,.amb-mou') ? '' : text;
    id('n3-dia-estat').textContent = valor && (data.querySelector('.n3-data-font') ? 'Sentinel-2 · ' : '') + valor;
  }
  const dates = new MutationObserver(dia);
  dates.observe(data,{subtree:true,childList:true,characterData:true});
  dates.observe(esc,{attributes:true,attributeFilter:['class']});
  dia();

  const pos = id('n3-pos'), alt = id('n3-alt'), regle = id('n3-escala');
  const fmt = new Intl.NumberFormat(lang,{minimumFractionDigits:4,maximumFractionDigits:4});
  function punt(ll, etiqueta) {
    pos.title = etiqueta;
    pos.textContent = fmt.format(Math.abs(ll.lat)) + '° ' + (ll.lat < 0 ? 'S' : 'N') + '  ' +
      fmt.format(Math.abs(ll.lng)) + '° ' + (ll.lng < 0 ? (lang === 'en' ? 'W' : 'O') : 'E');
    const terreny = mapa.getTerrain();
    const h = terreny && id('n3-avis').hidden ? mapa.queryTerrainElevation(ll) : null;
    alt.textContent = Number.isFinite(h) ? '△ ' + Math.round(h / (terreny.exaggeration || 1)).toLocaleString(lang) + '\u00a0m' : '—';
  }
  function actualitza() {
    punt(mapa.getCenter(),centre);
    const x = esc.clientWidth / 2, y = esc.clientHeight / 2;
    const metres = mapa.unproject([x-50,y]).distanceTo(mapa.unproject([x+50,y]));
    if (!(metres > 0 && Number.isFinite(metres))) { regle.textContent = ''; return; }
    const ordre = 10 ** Math.floor(Math.log10(metres));
    const pas = [5,2,1].find(i => i * ordre <= metres) * ordre;
    regle.style.width = Math.round(100 * pas / metres) + 'px';
    regle.textContent = pas >= 1000 ? pas / 1000 + '\u00a0km' : pas + '\u00a0m';
  }
  let espera = 0, lloc;
  mapa.on('mousemove', e => {
    if (mapa.isMoving() || e.originalEvent.buttons) return;
    lloc = e.lngLat;
    if (!espera) espera = setTimeout(() => { espera = 0; if (lloc && !mapa.isMoving()) punt(lloc,cursor); }, 80);
  });
  mapa.on('mouseout', () => { lloc = null; punt(mapa.getCenter(),centre); });
  mapa.on('movestart', () => { lloc = null; });
  mapa.on('moveend', actualitza);
  mapa.on('resize', actualitza);
  mapa.on('idle', () => { if (!lloc) actualitza(); });
  actualitza();
}
