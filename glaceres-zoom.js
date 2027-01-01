// Un únic enquadrament per als dos vols i els perímetres. Les coordenades u,v
// són fraccions de la foto sencera des de la cantonada superior esquerra.
window.zoomGlaceres = function (desa) {
  const $ = id => document.getElementById(id);
  const scene = $('scene'), edges = scene.querySelectorAll('#edges,#edges-right'), split = $('slide'), plus = $('zoom');
  const lang = document.documentElement.lang.slice(0, 2);
  const [more, less, fit, home, help, title, keys] = ({
    ca: ['Apropa', 'Allunya', 'Enquadra la glacera', 'Torna a la vista inicial',
      'Mou la barra per comparar. Amplia amb dos dits o la roda i arrossega la imatge.',
      'Comparador de vols', 'Fletxes per desplaçar la imatge, + i − per ampliar i reduir, 0 per tornar a la vista inicial.'],
    es: ['Acercar', 'Alejar', 'Encuadrar el glaciar', 'Volver a la vista inicial',
      'Mueve la barra para comparar. Amplía con dos dedos o la rueda y arrastra la imagen.',
      'Comparador de vuelos', 'Flechas para mover la imagen, + y − para ampliar y reducir, 0 para volver a la vista inicial.'],
    en: ['Zoom in', 'Zoom out', 'Fit glacier', 'Reset view',
      'Drag the divider to compare. Pinch or scroll to zoom, then drag the image to pan.',
      'Aerial image comparison', 'Use the arrow keys to pan, + and − to zoom and 0 to reset the view.']
  })[lang] || [];
  if (!more || !window.PointerEvent) return null;
  const ui = document.createElement('div');
  ui.id = 'gel-zoom';
  ui.setAttribute('role','group');
  ui.setAttribute('aria-label','Zoom');
  ui.setAttribute('translate','no');
  ui.innerHTML = '<button type="button" id="gel-minus">−</button>' +
    '<input type="range" min="0" max="700" step="1" value="0" aria-label="Zoom">' +
    '<output aria-live="off"></output>' +
    '<button type="button" id="gel-fit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M4 16l5-7 4 5 3-4 4 6"/></svg></button>' +
    '<button type="button" id="gel-reset"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/></svg></button>';
  const minus=ui.querySelector('#gel-minus'), slider=ui.querySelector('input'), value=ui.querySelector('output');
  const frame=ui.querySelector('#gel-fit'), reset=ui.querySelector('#gel-reset');
  plus.textContent='+';
  plus.classList.remove('boto-play');
  slider.after(plus);
  scene.after(ui);
  for (const [b,t] of [[plus,more],[minus,less],[frame,fit],[reset,home]]) {
    b.setAttribute('aria-label',t);
    b.title=t;
    b.setAttribute('aria-controls','scene');
  }
  scene.tabIndex=0;
  scene.setAttribute('role','group');
  scene.setAttribute('aria-label',title);
  scene.setAttribute('aria-description',keys);
  scene.classList.add('gel-lliure');
  $('credit-vol').parentElement.querySelector('span').textContent=help;

  const MIN=1, MAX=128, W=960, H=652;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const sources=new Map(), points=new Map();
  let view, target, timer, raf, drag;

  // Amb el centre limitat a les vores no hi ha espais buits en arrossegar.
  function bounded(z,u,v) {
    z=clamp(z,MIN,MAX);
    const half=.5/z;
    return {z,u:clamp(u,half,1-half),v:clamp(v,half,1-half)};
  }
  const whole=bounded(1,.5,.5);
  function place(img,box) {
    const {z,u,v}=view;
    img.style.transform='translate('+100*(box.u-u)*z+'%,'+100*(box.v-v)*z+'%) scale('+z/box.z+')';
  }
  function draw() {
    raf=0;
    const {z,u,v}=view;
    for (const {img,detail} of sources.values()) {
      place(img,whole);
      if(detail) place(detail.img,detail.box);
    }
    const box=[(u-.5/z)*W,(v-.5/z)*H,W/z,H/z].join(' ');
    for (const layer of edges) layer.setAttribute('viewBox',box);
    scene.classList.toggle('gel-aprop',z>1);
    const label='×'+z.toLocaleString(lang,{maximumFractionDigits:2});
    if (value.textContent!==label) value.textContent=label;
    slider.value=Math.round(Math.log2(z)*100);
    slider.setAttribute('aria-valuetext',label);
    minus.disabled=reset.disabled=z===1;
    plus.disabled=z===MAX;
  }
  // Durant el gest es transforma l'última imatge disponible. En deixar-la anar,
  // demanem el retall a la resolució del vol sense esborrar la vista anterior.
  function detailFor(source) {
    const {z,u,v}=view, {img,lon,lat}=source;
    if(z===1) {
      source.pending=null;
      source.detail?.img.remove();
      source.detail=null;
      return;
    }
    if(!img.isConnected) return;
    const x=lon+(u-.5)*.05, y=lat-(v-.5)*.025, a=.025/z, b=.0125/z;
    const bounds=[y-b,x-a,y+b,x+a].map(n=>n.toFixed(8)).join(',');
    const url=img.src.replace(/&BBOX=[^&]+/,'&BBOX='+bounds);
    if(source.pending===url || source.detail?.img.src===url) return;
    const sharp=new Image(), box=view;
    source.pending=url;
    sharp.alt='';
    sharp.decoding='async';
    sharp.onerror=()=>{if(source.pending===url)source.pending=null};
    sharp.onload=()=>{
      if(source.pending!==url || !img.isConnected) return;
      source.pending=null;
      if(box.z!==view.z || box.u!==view.u || box.v!==view.v) return;
      source.detail?.img.remove();
      source.detail={img:sharp,box};
      img.after(sharp);
      place(sharp,box);
    };
    sharp.src=url;
  }
  function settle() {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if(points.size) return;
      for(const src of sources.values())detailFor(src);
      desa();
    },180);
  }
  function move(z,u,v) {
    view=bounded(z,u,v);
    if(!raf)raf=requestAnimationFrame(draw);
  }
  // El punt sota el ratolí o entre els dos dits es manté sota el gest.
  function zoom(z,x=.5,y=.5) {
    z=clamp(z,MIN,MAX);
    move(z,view.u+(x-.5)*(1/view.z-1/z),view.v+(y-.5)*(1/view.z-1/z));
    settle();
  }
  plus.onclick=()=>zoom(view.z*Math.SQRT2);
  minus.onclick=()=>zoom(view.z/Math.SQRT2);
  slider.oninput=()=>zoom(2**(+slider.value/100));
  reset.onclick=()=>zoom(1);
  frame.onclick=()=>{move(target.z,target.u,target.v);settle()};
  scene.addEventListener('keydown',e=>{
    if(e.target!==scene || e.altKey || e.ctrlKey || e.metaKey)return;
    const step=.12/view.z;
    switch(e.key){
      case '+':case '=': plus.click();break;
      case '-':minus.click();break;
      case '0':case 'Home':reset.click();break;
      case 'ArrowLeft':move(view.z,view.u-step,view.v);break;
      case 'ArrowRight':move(view.z,view.u+step,view.v);break;
      case 'ArrowUp':move(view.z,view.u,view.v-step);break;
      case 'ArrowDown':move(view.z,view.u,view.v+step);break;
      default:return;
    }
    e.preventDefault();settle();
  });
  scene.addEventListener('wheel',e=>{
    if(!e.deltaY || points.size || (view.z===1 && e.deltaY>0))return;
    e.preventDefault();
    const r=scene.getBoundingClientRect();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);
    zoom(view.z*2**(-clamp(delta,-200,200)/300),(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  },{passive:false});

  function measure() {
    const [a,b]=points.values();
    return b ? {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))} : a;
  }
  function start(single) {
    const r=scene.getBoundingClientRect(), p=measure();
    const curtain=single && (view.z===1 || Math.abs(p.x-r.left-r.width*split.value/100)<24);
    drag={r,p,base:view,curtain};
    scene.classList.toggle('gel-mou',!curtain);
  }
  function divide(x) {
    split.value=clamp((x-drag.r.left)/drag.r.width*100,0,100);
    split.dispatchEvent(new Event('input',{bubbles:true}));
  }
  scene.addEventListener('pointerdown',e=>{
    if(e.button!==0 || points.size>=2)return;
    scene.setPointerCapture(e.pointerId);
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    start(points.size===1);
  });
  scene.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId)) return;
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const {r,p,base,curtain}=drag, q=measure();
    if(curtain){
      if(!drag.started && e.pointerType==='touch' && Math.abs(q.x-p.x)<=Math.abs(q.y-p.y)+3)return;
      drag.started=true;
      divide(q.x);
      return;
    }
    const z=q.d ? clamp(base.z*q.d/p.d,MIN,MAX) : base.z;
    move(z,base.u+((p.x-r.left)/r.width-.5)/base.z-((q.x-r.left)/r.width-.5)/z,
           base.v+((p.y-r.top)/r.height-.5)/base.z-((q.y-r.top)/r.height-.5)/z);
  });
  function up(e) {
    if(!points.delete(e.pointerId))return;
    if(points.size){start(false);return}
    scene.classList.remove('gel-mou');
    if(drag.curtain){
      if(e.type==='pointerup'){
        divide(e.clientX);
        split.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }else settle();
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])scene.addEventListener(name,up);
  return {
    init(params,site,rings) {
      clearTimeout(timer);cancelAnimationFrame(raf);
      points.clear();sources.clear();
      scene.classList.remove('gel-mou');
      const read=(key,fallback)=>{
        const n=params?.get(key);
        return n && Number.isFinite(+n)?+n:fallback;
      };
      view=bounded(read('z',1),read('u',.5),read('v',.5));
      this.fit(site,rings);
      draw();
    },
    fit(site,rings) {
      // El centre del sector no sempre coincideix amb el del gel actual.
      const [, , , ,lat,lon]=site;
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      for(const ring of rings)for(const [x,y] of ring){
        const u=.5+(x-lon)/.05,v=.5-(y-lat)/.025;
        l=Math.min(l,u);r=Math.max(r,u);t=Math.min(t,v);b=Math.max(b,v);
      }
      // Deixem lloc a les dates de les fotos a la part superior del mòbil.
      const marge=Math.min(.33,Math.max(.10,61/Math.max(1,scene.clientHeight)));
      const z=clamp(Math.min(.82/(r-l),(.92-marge)/(b-t)),MIN,MAX);
      target=l<=r ? bounded(z,(l+r)/2,(t+b)/2-(marge-.08)/(2*z)) : whole;
      frame.disabled=l>r;
    },
    source(panel,img,lat,lon) {
      const src={img,lat,lon};
      sources.set(panel,src);
      place(img,whole);detailFor(src);
    },
    write(params) {
      params.set('z',String(+view.z.toFixed(5)));
      if(view.z>1){
        params.set('u',String(+view.u.toFixed(8)));
        params.set('v',String(+view.v.toFixed(8)));
      }
    }
  };
};
