/* Sentinel-2 L2A, 10 m. Un sol WebP sense pèrdua per sector.
   Cada fila del mosaic conté cinc dates, d'esquerra a dreta.
   Les imatges procedeixen de les bandes B04/B03/B02, sense perímetres. */
window.gelSatellit = function (ctx) {
  'use strict';
  const {root, sites, t, el, icon} = ctx;
  // Metadades STAC. Lletra del satèl·lit, data UTC i número de seqüència.
  const sequences = [
    ['B201709080', 'B201809230', 'A201908241', 'B202009023', 'B202108282', 'B202208031', 'B202309270', 'B202408220', 'A202509030', 'A202608290'],
    ['B201709080', 'B201809230', 'A201908241', 'B202009023', 'B202108282', 'B202209220', 'B202309270', 'B202408220', 'A202509030', 'A202608290'],
    ['B201709080', 'B201809230', 'A201908241', 'B202009023', 'B202108282', 'A202209100', 'A202309250', 'B202408220', 'A202509030', 'A202608290'],
    ['B201709080', 'B201809230', 'A201908241', 'B202009023', 'B202108282', 'A202208080', 'B202309270', 'B202408220', 'A202509030', 'A202608290'],
    ['B201709080', 'B201809230', 'A201908241', 'B202009023', 'B202108282', 'A202208280', 'B202309270', 'B202408220', 'A202509030', 'A202608290'],
    ['B201709080', 'B201809230', 'A201909031', 'A202008081', 'B202108283', 'B202208230', 'A202308230', 'B202408220', 'A202509031', 'A202608291'],
  ];
  const sectors = [0, 1, 2, 0, 2, 2, 3, 2, 0, 0, 1, 2, 4, 1, 1, 2, 5, 2];
  const scenes = sectors.map(k=>sequences[k]);
  // Centres WGS84 dels retalls de 10 m ajustats a la quadrícula de cada tessel·la.
  const centres=[
    [42.639008,.647218],[42.680252,.036632],[42.771249,-.143722],[42.649091,.638781],
    [42.695314,-.057362],[42.695217,-.039666],[42.654392,.429275],[42.778541,-.143631],
    [42.694357,.495194],[42.626600,.666367],[42.703885,.031680],[42.783977,-.259149],
    [42.705396,.022230],[42.717635,.129675],[42.725663,.142292],[42.838847,-.286946],
    [42.798603,1.089764],[42.775333,-.137789]
  ];
  // Núvols visibles al retall, segons la revisió local, no el percentatge de tota la tessel·la.
  const partlyCloudy={2020:[10,13,14],2021:[16],2022:[0,1,6,9,13,16]};
  const firstYear=2017, count=10;
  const years=Array.from({length:count},(_,i)=>firstYear+i);
  const lang=t('ca','es','en-GB');
  const dateFormat=new Intl.DateTimeFormat(lang,{day:'numeric', month:'short',year:'numeric',timeZone:'UTC'});
  const label=t('Neu i gel estiu a estiu','Nieve y hielo verano a verano','Summer snow and ice by year');
  const name=()=>ctx.name?.(index)||sites[index][0];
  const link=(parent,label,href)=>{
    const a=el(parent,'a','',label);
    a.href=href;
    a.target='_blank';
    a.rel='noopener noreferrer';
    return a;
  };
  const button=(parent,cls,fn)=>{
    const b=el(parent,'button',cls);
    b.type='button';
    b.onclick=fn;
    return b;
  };
  root.classList.add('gs2');
  const head=el(root,'div','gx-subhead');
  const title=el(head,'h3');
  el(head,'span','gs2-tag','Sentinel-2 · 10 m/'+t('píxel','píxel','pixel'));
  const grid=el(root,'div','gs2-grid');
  const main=el(grid,'div','gs2-main');
  const stage=el(main,'div','gs2-stage');
  const shot=el(stage,'div','gs2-shot');
  shot.setAttribute('role','img');
  const right=el(shot,'canvas','gs2-photo');
  const left=el(shot,'canvas','gs2-photo gs2-left');
  const leftDate=el(shot,'span','gs2-a');
  const rightDate=el(shot,'span','gs2-b');
  const bar=el(shot,'span','gs2-scale');
  const compass=el(shot,'span','gs2-north','N');
  icon(compass,'M12 2 4 21 12 16 20 21Z M12 2V16');
  const split=el(stage,'span','gs2-split');
  split.setAttribute('aria-hidden','true');
  icon(split,'M9 6 3 12 9 18M15 6 21 12 15 18');
  const slider=el(stage,'input');
  slider.type='range';slider.min='0';slider.max='100';slider.value='50';
  slider.setAttribute('aria-label',t('Posició de la línia de comparació','Posición de la línea de comparación','Comparison divider position'));
  const status=el(stage,'div','gs2-load');
  status.setAttribute('role','status');
  const hint=el(main,'div','gs2-hint');
  const controls=el(grid,'div','gs2-controls');
  const row=el(controls,'div','gs2-row');
  const current=el(row,'strong');
  current.setAttribute('aria-live','polite');
  const play=button(row,'gx-btn',()=>playing?stop():start());
  const gallery=el(controls,'div','gs2-years');
  gallery.setAttribute('role','group');
  gallery.setAttribute('aria-label',t('Tria l’estiu','Elige el verano','Select summer'));
  const miniatures=years.map((year,j)=>{
    const b=button(gallery,'',()=>{
      stop();
      if(j===a)a=bIndex;
      bIndex=j;
      if(+slider.value>76)slider.value=50;
      render(true);
    });
    const mini=el(b,'canvas');
    mini.setAttribute('aria-hidden','true');
    el(b,'span','',String(year));
    return {b,mini};
  });
  const switchRow=el(controls,'div','gs2-compare');
  const toggle=el(switchRow,'label');
  const compare=el(toggle,'input');
  compare.type='checkbox';compare.checked=true;
  const compareText=t('Compara amb','Compara con','Compare with');
  el(toggle,'span','',compareText);
  const reference=el(switchRow,'select');
  reference.setAttribute('aria-label',t('Any de l’esquerra','Año de la izquierda','Left-hand year'));
  years.forEach((y,j)=>reference.add(new Option(String(y),String(j))));
  reference.onchange=()=>{
    stop();
    if(+reference.value===bIndex)bIndex=a;
    a=+reference.value;
    compare.checked=true;
    if(+slider.value<24)slider.value=50;
    render(true);
  };
  compare.onchange=()=>{stop();slider.value=50;render(true);};
  el(controls,'p','gs2-explain',t(
    'La neu que persisteix a l’estiu pot tapar el gel. El gel descobert sol ser més gris i pot quedar amagat sota roques o a l’ombra. La zona blanca no indica la superfície de la glacera.',
    'La nieve que persiste en verano puede cubrir el hielo. El hielo expuesto suele ser más gris y puede quedar oculto bajo rocas o en la sombra. La zona blanca no indica la superficie del glaciar.',
    'Lingering summer snow can cover the ice. Exposed ice is often greyer and can be hard to see under rocks or in shadow. The white area does not measure glacier size.'));
  const links=el(root,'div','gs2-links');
  const details=el(root,'details','gx-method');
  el(details,'summary','',t('Selecció d’imatges i fonts','Selección de imágenes y fuentes','Image selection and sources'));
  const method=el(details,'p');
  const metadata=el(details,'div','gs2-links');
  const credits=el(details,'div','gs2-links');
  link(credits,'Sentinel-2 L2A · Copernicus','https://sentiwiki.copernicus.eu/web/s2-products');
  link(credits,'Earth Search · AWS','https://registry.opendata.aws/sentinel-2-l2a-cogs/');
  link(credits,t('Neu, núvols i ombres','Nieve, nubes y sombras','Snow, clouds and shadows')+' · Aberle et al. (2025)','https://doi.org/10.5194/tc-19-1675-2025');
  const attribution=link(root,'Contains modified Copernicus Sentinel data (2017–2026)','https://dataspace.copernicus.eu/terms-and-conditions');
  attribution.className='gs2-credit';
  let index=-1,frames=[],a=0,bIndex=count-1,playing=false,timer,ready=false,loading;
  function show(canvas,j){
    const w=loading.naturalWidth/5,h=loading.naturalHeight/2;
    canvas.width=w;canvas.height=h;
    canvas.getContext('2d').drawImage(loading,(j%5)*w,Math.floor(j/5)*h,w,h,0,0,w,h);
  }
  function position(){
    const x=+slider.value;
    stage.style.setProperty('--gs2-pos',x+'%');
    slider.setAttribute('aria-valuetext',years[a]+' · '+x+'%, '+years[bIndex]+' · '+(100-x)+'%');
    leftDate.hidden=!compare.checked||x<24;
    rightDate.hidden=compare.checked&&x>76;
  }
  slider.oninput=position;
  function render(notify=false){
    const comparing=compare.checked;
    const fa=frames[a], fb=frames[bIndex];
    const visible=comparing?[fa,fb]:[fb];
    const desc=name()+' · Sentinel-2 · '+visible.map(f=>f.label).join(' / ');
    shot.setAttribute('aria-label',desc);
    shot.hidden=!ready;
    slider.hidden=split.hidden=!ready||!comparing;
    left.hidden=!comparing;
    reference.value=String(a);
    reference.disabled=!comparing;
    current.textContent=fb.label;
    leftDate.textContent=fa.year;
    rightDate.textContent=fb.year;
    position();
    if(ready){
      show(right,bIndex);
      if(comparing)show(left,a);
    }
    hint.textContent=comparing?t('Mou la línia per comparar els dos estius.','Mueve la línea para comparar los dos veranos.','Drag the line to compare the two summers.'):
      t('Tria un any o reprodueix tota la sèrie.','Elige un año o reproduce toda la serie.','Select a year or play the full series.');
    const cloudy=visible.filter(f=>partlyCloudy[f.year]?.includes(index));
    if(cloudy.length)el(hint,'strong','',t('Núvols en part de la imatge','Nubes en parte de la imagen','Partial cloud cover')+' · '+cloudy.map(f=>f.year).join(', '));
    miniatures.forEach(({b},j)=>{
      b.setAttribute('aria-pressed',String(j===bIndex));
      b.classList.toggle('gs2-reference',comparing&&j===a);
      b.setAttribute('aria-label',frames[j].label+(comparing&&j===a?t(' · esquerra',' · izquierda',' · left'):''));
      b.title=frames[j].label;
    });
    links.replaceChildren();
    metadata.replaceChildren();
    el(links,'strong','','Copernicus Browser');
    for(const f of visible){
      const params=new URLSearchParams({
        zoom:'15',lat:centres[index][0],lng:centres[index][1],themeId:'DEFAULT-THEME',
        datasetId:'S2_L2A_CDAS',fromTime:f.date+'T00:00:00.000Z',toTime:f.date+'T23:59:59.999Z',
        layerId:'1_TRUE_COLOR',cloudCoverage:'100',dateMode:'SINGLE'
      });
      const l=link(links,f.label,'https://browser.dataspace.copernicus.eu/?'+params);
      l.setAttribute('aria-label','Copernicus Browser · '+name()+' · '+f.label);
      icon(l,'M12 5H5V19H19V12 M12 12 20 4 M14 4H20V10');
      link(metadata,f.id,'https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/'+f.id);
    }
    if(notify)ctx.changed?.();
  }
  function stop(){
    clearTimeout(timer);
    playing=false;
    current.setAttribute('aria-live','polite');
    play.textContent=t('Reprodueix','Reproducir','Play');
    icon(play,'M7 4 20 12 7 20Z');
  }
  function start(){
    if(!ready)return;
    compare.checked=false;
    playing=true;
    current.setAttribute('aria-live','off');
    play.textContent=t('Pausa','Pausa','Pause');
    icon(play,'M7 4V20 M17 4V20');
    let j=bIndex===count-1?0:bIndex;
    const next=()=>{
      if(!playing)return;
      bIndex=j++;
      if(a===bIndex)a=bIndex?0:count-1;
      render(true);
      if(j===count)stop();
      else timer=setTimeout(next,1400);
    };
    next();
  }
  function update(i){
    if(!sites[i]||index===+i)return;
    index=+i;
    stop();
    ready=false;
    title.textContent=label+' · '+name();
    const tile=index===16?'31TCH':'30TYN';
    frames=scenes[index].map(code=>{
      const year=code.slice(1,5),date=year+'-'+code.slice(5,7)+'-'+code.slice(7,9);
      const id='S2'+code[0]+'_'+tile+'_'+code.slice(1,9)+'_'+code[9]+'_L2A';
      return {id,year,date,label:dateFormat.format(new Date(date+'T12:00Z'))};
    });
    method.textContent=t(
      'Per a cada sector i any hem triat una imatge de l’agost o el setembre en què es vegi bé la zona. La data de la presa, les nevades recents i les ombres poden alterar la comparació. Mantenim l’enquadrament i l’escala de cada sector i apliquem el mateix ajust de brillantor a les bandes de color natural B04, B03 i B02. La fletxa indica el nord de la quadrícula UTM.',
      'Para cada sector y año hemos elegido una imagen de agosto o septiembre con buena visibilidad de la zona. La fecha de la toma, las nevadas recientes y las sombras pueden alterar la comparación. Mantenemos el encuadre y la escala de cada sector y aplicamos el mismo ajuste de brillo a las bandas de color natural B04, B03 y B02. La flecha indica el norte de la cuadrícula UTM.',
      'We selected one August or September scene per sector and year for visibility. Capture dates, recent snowfall and shadows can affect comparisons. The view and scale stay fixed within each sector. The natural colour bands B04, B03 and B02 share the same brightness adjustment. The arrow shows UTM grid north.');
    el(method,'span','gs2-grid-id',t('Tessel·la','Tesela','Tile')+' '+tile+' · '+centres[index].join(', ')+' · WGS84');
    play.disabled=true;
    miniatures.forEach(({mini})=>{mini.width=1;mini.height=1;});
    status.hidden=false;
    status.textContent=t('Carregant imatges…','Cargando imágenes…','Loading images…');
    render();
    const img=loading=new Image();
    img.onload=()=>{
      if(img!==loading)return;
      if(img.naturalWidth%5||img.naturalHeight%2||img.naturalWidth*4!==img.naturalHeight*15){img.onerror();return;}
      ready=true;
      play.disabled=false;
      status.hidden=true;
      const w=img.naturalWidth/5,metres=w>=200?500:200;
      bar.textContent=metres+' m';
      bar.style.width=metres*10/w+'%';
      miniatures.forEach(({mini},k)=>show(mini,k));
      render();
    };
    img.onerror=()=>{
      if(img!==loading)return;
      status.textContent=t('Imatges no disponibles. Pots obrir les dates a Copernicus.','Imágenes no disponibles. Puedes abrir las fechas en Copernicus.','Images unavailable. Open the dates in Copernicus.');
      button(status,'gx-btn',()=>{const n=index;index=-1;update(n);}).textContent=t('Torna-ho a provar','Volver a intentar','Try again');
    };
    img.src='dades/gel-satellit/'+index+'.webp';
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{
    if(!entry.isIntersecting&&playing)stop();
  }).observe(root);
  update.pause=stop;
  update.state=()=>({s2a:compare.checked?years[a]:0,s2b:years[bIndex]});
  update.restore=p=>{
    stop();
    const l=years.indexOf(+p.get('s2a')),r=years.indexOf(+p.get('s2b'));
    bIndex=r<0?count-1:r;
    a=l<0?0:l;
    if(a===bIndex)a=bIndex?0:count-1;
    compare.checked=p.get('s2a')!=='0';
    slider.value=50;
    render();
  };
  update(ctx.index??0);
  return update;
};
