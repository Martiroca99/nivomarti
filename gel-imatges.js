/* Vols i inventaris separats. L'ordre segueix les dates publicades i cada fotograma
   reutilitza un enquadrament únic per sector, sense interpolar cap perímetre. */
window.gelImatges = function (ctx) {
  'use strict';
  const {root, sites, cryo, glaciers, rgi, first, second, vols, limitsVol, reference, t, fmt} = ctx;
  const W=1080, H=720;
  const el=(parent,tag,cls,label)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!=null)node.textContent=label;
    parent.append(node);
    return node;
  };
  function icon(target,path){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const line=document.createElementNS(svg.namespaceURI,'path');
    line.setAttribute('d',path);
    svg.append(line);
    target.prepend(svg);
  }
  function button(parent,label,fn,cls=''){
    const b=el(parent,'button',cls,label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function group(parent,cls,name){
    const row=el(parent,'div',cls);
    row.setAttribute('role','group');
    row.setAttribute('aria-label',name);
    return row;
  }
  root.classList.add('gi');
  const top=el(root,'div','g-cap');
  el(top,'h3','',t('L’evolució del gel','La evolución del hielo','Glacier change'));
  const select=el(top,'select');
  select.setAttribute('aria-label',t('Glacera de la seqüència','Glaciar de la secuencia','Glacier in the sequence'));
  sites.forEach(([name],i)=>select.add(new Option(name,String(i))));
  select.onchange=()=>ctx.select?ctx.select(+select.value):update(+select.value);
  // El selector compartit evita mostrar dues vegades la mateixa llista de sectors.
  select.hidden=!!root.closest('#explora-gel')?.querySelector('.gx-head select');
  const step=el(top,'span','gi-step');
  const body=el(root,'div','gi-grid');
  const viewer=el(body,'div','gi-view');
  viewer.setAttribute('role','img');
  const canvas=el(viewer,'canvas');canvas.width=W;canvas.height=H;
  const badge=el(viewer,'strong','gi-date');
  const overlay=el(viewer,'span','gi-status');
  const aside=el(body,'div','gi-controls');
  const mode=group(aside,'gi-modes',t('Seqüència','Secuencia','Sequence'));
  const photos=button(mode,t('Ortofotos','Ortofotos','Aerial photos'),()=>changeMode(true));
  const outlines=button(mode,t('Perímetres','Perímetros','Outlines'),()=>changeMode(false));
  icon(photos,'M3 4H21V20H3Z M3 16 9 10 14 15 17 12 21 16 M15 8H16');
  icon(outlines,'M4 10Q4 5 10 4T19 8Q23 14 17 18T7 19Q2 18 4 10Z M9 10Q12 6 15 11T11 15Q7 14 9 10Z');
  const line=group(aside,'gi-years',t('Dates disponibles','Fechas disponibles','Available dates'));
  const actions=el(aside,'div','gi-actions');
  const play=button(actions,'',()=>running?stop():start(),'gi-primary');
  const make=button(actions,t('Exporta','Exportar','Export'),createStory);
  make.setAttribute('aria-haspopup','dialog');
  icon(make,'M12 3V16 M7 11 12 16 17 11 M4 17V21H20V17');
  const meta=el(aside,'div','gi-meta');
  meta.setAttribute('aria-live','polite');
  const stat=el(aside,'div','gi-values');
  mode.after(stat);
  const legend=el(meta,'strong');
  const source=el(meta,'span');
  const explanation=el(aside,'div','gi-note');
  const stage=el(root,'dialog','gi-story');
  const toolbar=el(stage,'div','gi-toolbar');
  const title=el(toolbar,'strong','',t('Exporta','Exportar','Export'));
  title.id='gi-story-title';
  stage.setAttribute('aria-labelledby',title.id);
  button(toolbar,t('Tanca','Cerrar','Close'),()=>stage.close());
  icon(toolbar.querySelector('button'),'M6 6 18 18 M6 18 18 6');
  const formats=group(stage,'gi-formats',t('Format de sortida','Formato de salida','Export format'));
  const options=[
    ['story',t('Story','Historia','Story')+' 9∶16'],
    ['poster',t('Infografia','Infografía','Infographic')],
    ['pdf','PDF'],
    ['video',t('Vídeo','Vídeo','Video')]
  ];
  for(const [key,label] of options){
    const b=button(formats,label,()=>generate(key));
    b.dataset.format=key;
  }
  const preview=el(stage,'img');
  const movie=el(stage,'video');
  movie.controls=true;movie.playsInline=true;movie.muted=true;movie.hidden=true;
  const progress=el(stage,'progress');
  progress.setAttribute('aria-label',t('Progrés del vídeo','Progreso del vídeo','Video progress'));
  progress.hidden=true;
  const notice=el(stage,'div','gi-notice');
  notice.setAttribute('role','status');
  const controls=el(stage,'div','gi-actions');
  const link=el(controls,'a','gi-primary',t('Descarrega PNG','Descarga PNG','Download PNG'));
  const share=button(controls,t('Comparteix','Compartir','Share'),async()=>{
    if(!shareFile)return;
    try{await navigator.share({files:[shareFile]});}
    catch(e){if(e.name!=='AbortError')notice.textContent=t('Descarrega el fitxer per compartir-lo.','Descarga el archivo para compartirlo.','Download the file to share it.');}
  });
  const download=link.firstChild;
  icon(link,'M12 3V16 M7 11 12 16 17 11 M4 17V21H20V17');
  icon(share,'M12 16V3 M7 8 12 3 17 8 M7 12H4V21H20V12H17');
  const logo=new Image();
  logo.src='img/app/icona.svg';
  let i=-1,frames=[],frame=0,layers=[],bounds,photoMode=false,running=false,timer,active=false;
  let generation=0,loaded=null,storyUrl=null,shareFile=null,exportId=0,cancelMovie;
  const rights=t('Condicions','Condiciones','Terms');
  const recentFr=t('Mosaic de diversos vols','Mosaico de varios vuelos','Mosaic of multiple flights');
  const cache=new Map();
  const isFr=()=>sites[i][1]==='FR';
  const name=layer=>i===3&&layer?.area!=null?t('Maladeta oriental','Maladeta oriental','Eastern Maladeta'):sites[i][0];
  const photoSource=f=>isFr()?'© IGN France · BD ORTHO® · Licence Ouverte 2.0':
    '© IGN España · '+(f?.flight?.[1]==='AMS_1956-1957'?'AMS':'PNOA')+' · CC BY 4.0 scne.es';
  const credits={
    GLIMS:'GLIMS / NSIDC · IPE-CSIC 715 · doi:10.7265/N5V98602',
    RGI:'RGI Consortium (2017) · RGI 6.0 · CC BY 4.0 · doi:10.7265/N5-RGI-60',
    CryoPyr:'Izagirre et al. (2024) · CryoPyr/IPE-CSIC · CC BY 4.0 · doi:10.5281/zenodo.24463239',
    ERHIN:'ERHIN · '+rights+' MITECO · laneuenxifres.cat/glaceres.html#fonts-vols',
    MITECO:'Pérez-Alberti (2019), figs. I.7–8 · '+rights+' MITECO',Marti:'Marti et al. (2015) · CC BY 3.0 · doi:10.5194/tc-9-1773-2015'
  };
  const approx=l=>l.area==null?'≈ ':'';
  function survey(db,ids,year,color,source){
    return {year,color,source,rings:ids.flatMap(k=>db[k][2]),area:ids.reduce((sum,k)=>sum+db[k][1]*100,0)};
  }
  function prepare(){
    layers=[survey(glaciers,first[i],2000,'#ffd267','GLIMS'),survey(rgi,second[i],2011,'#58edf0','RGI')];
    if(cryo[i])layers.push({year:2023,source:'CryoPyr',area:cryo[i][1],rings:cryo[i][4].flat(),color:'#ff87c9'});
    layers=layers.concat(limitsVol[i]||[]).filter(l=>l.rings.length).sort((a,b)=>a.year-b.year);
    let west=180,east=-180,south=90,north=-90;
    for(const l of layers)for(const ring of l.rings)for(const [x,y] of ring){
      west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
    }
    const lat=(north+south)/2,lon=(west+east)/2;
    const ratio=(W/H)/Math.cos(lat*Math.PI/180);
    const dy=Math.max(north-south,(east-west)/ratio,.0016)*1.46,dx=ratio*dy;
    bounds={x:lon-dx/2,y:lat+dy/2,dx,dy};
  }
  function urlFor(flight){
    const {x,y,dx,dy}=bounds;
    const fr=isFr(),box=[y-dy,x,y,x+dx].map(v=>v.toFixed(7)).join(',');
    const layer=(fr?'ORTHOIMAGERY.ORTHOPHOTOS':'')+flight[1];
    return (fr?'https://data.geopf.fr/wms-r/wms':'https://www.ign.es/wms/pnoa-historico')+
      '?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS='+encodeURIComponent(layer)+
      '&STYLES=&CRS=EPSG:4326&BBOX='+box+'&WIDTH='+W+'&HEIGHT='+H+'&FORMAT=image/'+(fr?'png':'jpeg');
  }
  function request(url){
    if(cache.has(url))return cache.get(url);
    const promise=new Promise(resolve=>{
      // Sense CORS es pot mostrar el vol, però la story utilitza només el contorn vectorial.
      function attempt(cors){
        const img=new Image();
        if(cors)img.crossOrigin='anonymous';
        const clock=setTimeout(()=>{img.onerror=img.onload=null;img.removeAttribute('src');resolve(null);},15000);
        img.onerror=()=>{clearTimeout(clock);if(cors)attempt(false);else resolve(null);};
        img.onload=()=>{
          clearTimeout(clock);
          if(img.naturalWidth!==W||img.naturalHeight!==H){resolve(null);return;}
          if(cors){
            try{
              const check=document.createElement('canvas').getContext('2d');
              check.drawImage(img,0,0,32,32);
              const px=check.getImageData(0,0,32,32).data;
              if(!px.some((v,k)=>k%4===0&&v>4&&v<251&&px[k+3])){resolve(null);return;}
            }catch(_){cors=false;}
          }
          resolve({img,cors});
        };
        img.src=url;
      }
      attempt(true);
    });
    cache.set(url,promise);
    promise.then(result=>{if(!result&&cache.get(url)===promise)cache.delete(url);});
    return promise;
  }
  // Si el WMS no permet exportar, l'arxiu local té els mateixos dos vols
  // extrems amb un altre enquadrament. Els límits es projecten a la seva caixa.
  const archive=window.gelArxiu?.(t);
  function localFlight(index){
    if(!archive?.boxes[i]||index!==0&&index!==frames.length-1)return Promise.resolve(null);
    const [south,x,y,east]=archive.boxes[i],view={x,y,dx:east-x,dy:y-south};
    const url=archive.assets+'vol-'+i+'-'+(index===0?0:1)+'.webp';
    if(cache.has(url))return cache.get(url);
    const pending=new Promise(resolve=>{
      const img=new Image();
      const clock=setTimeout(()=>resolve(null),8000);
      img.onload=()=>{clearTimeout(clock);resolve({img,view})};
      img.onerror=()=>{clearTimeout(clock);resolve(null)};
      img.src=url;
    });
    cache.set(url,pending);
    pending.then(a=>{if(!a&&cache.get(url)===pending)cache.delete(url)});
    return pending;
  }
  function draw(c,l,withPhoto,dashed,view=bounds){
    c.save();
    if(!withPhoto){
      const bg=c.createLinearGradient(0,0,W,H);
      bg.addColorStop(0,'#123f63');bg.addColorStop(1,'#071e3c');c.fillStyle=bg;c.fillRect(0,0,W,H);
      c.strokeStyle='rgba(185,230,252,.12)';c.lineWidth=1;c.beginPath();
      for(let x=0;x<W;x+=60){c.moveTo(x,0);c.lineTo(x,H);}
      for(let y=0;y<H;y+=60){c.moveTo(0,y);c.lineTo(W,y);}
      c.stroke();
      c.beginPath();c.strokeStyle='#bdeaff45';c.lineWidth=1.5;
      for(let x=120;x<W;x+=120)for(let y=120;y<H;y+=120){
        c.moveTo(x-6,y);c.lineTo(x+6,y);c.moveTo(x,y-6);c.lineTo(x,y+6);
      }
      c.stroke();
    }
    if(l){
      c.beginPath();
      for(const ring of l.rings){
        ring.forEach(([lon,lat],k)=>{
          const x=W*(lon-view.x)/view.dx,y=H*(view.y-lat)/view.dy;
          if(k)c.lineTo(x,y);else c.moveTo(x,y);
        });
        c.closePath();
      }
      if(!withPhoto){c.fillStyle=l.color+'4d';c.fill('evenodd');}
      if(dashed)c.setLineDash([12,9]);
      c.lineJoin='round';c.strokeStyle='#041931dc';c.lineWidth=8;c.stroke();
      c.strokeStyle=l.color;c.lineWidth=4;c.stroke();
    }
    // Nord geogràfic i escala gràfica, també a la imatge exportada.
    c.fillStyle='#061d39d9';
    if(withPhoto)c.fillRect(W-90,22,62,102);
    c.font='700 25px system-ui';c.fillStyle='#fff';c.fillText('N',W-69,56);
    c.beginPath();c.moveTo(W-59,64);c.lineTo(W-43,109);c.lineTo(W-59,99);
    c.lineTo(W-75,109);c.closePath();c.fill();
    c.fillStyle='#78b3dc';c.beginPath();c.moveTo(W-59,64);c.lineTo(W-43,109);c.lineTo(W-59,99);c.fill();
    const metres=view.dy*111100;
    const scale=[10,20,50,100,200,500,1000,2000].filter(n=>n<metres*.25).pop()||10;
    const length=scale*H/metres;
    c.font='600 25px system-ui';c.fillStyle='#061d39d9';
    if(withPhoto)c.fillRect(24,H-95,Math.max(146,length+38),72);
    c.fillStyle='#fff';c.fillText(scale+'\u00a0m',42,H-62);
    c.fillRect(42,H-47,length,4);
    for(const n of [0,.5,1])c.fillRect(42+n*length-1.5,H-55,3,12);
    c.restore();
  }
  function stop(){
    clearTimeout(timer);
    running=false;
    play.textContent=t('Reprodueix','Reproducir','Play');
    icon(play,'M7 4 20 12 7 20Z');
    meta.setAttribute('aria-live','polite');
  }
  function start(){
    running=true;active=true;
    play.textContent=t('Pausa','Pausa','Pause');
    icon(play,'M7 5V19 M17 5V19');
    meta.setAttribute('aria-live','off');
    show(frame===frames.length-1?0:frame);
  }
  function changeMode(usePhotos){
    stop();
    photoMode=usePhotos;
    photos.setAttribute('aria-pressed',String(usePhotos));
    outlines.setAttribute('aria-pressed',String(!usePhotos));
    frames=usePhotos?[...vols[sites[i][1]]].reverse().map(flight=>{
      const l=reference(layers,flight);
      const [,id,start,end=start]=flight;
      // Una línia de dècades més tard no explica una ortofoto històrica.
      const close=l&&(l.flight===id||(start===null?l.year===2023:Math.max(start-l.year,l.year-end,0)<=5));
      return {label:start===null?t('IGN recent','IGN reciente','Latest IGN'):flight[0],flight,l:close?l:null,dash:!!close&&l.flight!==id};
    }):layers.map(l=>({label:String(l.year),l}));
    line.replaceChildren();
    frames.forEach((f,j)=>button(line,f.label,()=>{active=true;stop();show(j);}));
    explanation.textContent=usePhotos?
      t('Línia discontínua si el contorn és d’una altra data. El signe ≈ indica un traçat aproximat.','Línea discontinua si el contorno es de otra fecha. El signo ≈ indica un trazado aproximado.','Dashed lines mark outlines from a different date. ≈ marks an approximate outline.'):
      t('Cada pas mostra un perímetre documentat a la mateixa escala. Els inventaris poden agrupar el gel de manera diferent.','Cada paso muestra un perímetro documentado a la misma escala. Los inventarios pueden agrupar el hielo de forma distinta.','Each step shows a documented outline at the same scale. Inventory grouping may vary.');
    show(0);
  }
  async function show(j){
    const seq=++generation;
    clearTimeout(timer);
    frame=j;
    const f=frames[j];
    loaded=null;
    Array.from(line.children).forEach((b,k)=>b.setAttribute('aria-pressed',String(k===j)));
    badge.textContent=f.label;
    stat.replaceChildren();
    stat.hidden=photoMode;
    if(!photoMode){
      const base=layers.find(l=>l.area>0);
      if(f.l?.area!=null&&base){
        const delta=(f.l.area/base.area-1)*100;
        el(stat,'strong','',fmt(f.l.area)+'\u00a0ha');
        el(stat,'span','',f.l===base?t('Referència · ','Referencia · ','Baseline · ')+base.year:
          (delta>0?'+':'')+fmt(Math.round(delta*10)/10)+'\u00a0% · '+base.year+'–'+f.l.year);
        const track=el(stat,'div');
        el(track,'i').style.width=f.l.area/Math.max(...layers.map(l=>l.area||0))*100+'%';
      }else{
        el(stat,'span','',t('Contorn aproximat sense superfície publicada.','Contorno aproximado sin superficie publicada.','Approximate outline without a published area.'));
      }
    }
    ctx.changed?.();
    step.textContent=String(j+1).padStart(2,'0')+' / '+String(frames.length).padStart(2,'0');
    viewer.classList.toggle('gi-photo',photoMode);
    viewer.setAttribute('aria-label',name(f.l)+' · '+f.label);
    make.disabled=true;
    viewer.querySelector('img')?.remove();
    const c=canvas.getContext('2d');
    c.clearRect(0,0,W,H);
    legend.textContent='';source.textContent='';
    overlay.hidden=!photoMode;
    if(photoMode){
      overlay.textContent=t('Carregant el vol…','Cargando el vuelo…','Loading imagery…');
      if(!active)return;
      const asset=await request(urlFor(f.flight));
      if(generation!==seq)return;
      loaded=asset;
      if(asset){
        asset.img.alt='';
        viewer.prepend(asset.img);
        overlay.hidden=true;
        source.textContent=photoSource(f)+(f.flight[2]===null?' · '+recentFr:'');
      }else{
        overlay.textContent=t('Vol no disponible','Vuelo no disponible','Imagery unavailable');
      }
    }
    if(f.l&&(!photoMode||loaded)){
      draw(c,f.l,photoMode,f.dash);
      const l=f.l;
      legend.textContent=(f.dash?t('Referència','Referencia','Reference'):t('Contorn','Contorno','Outline'))+' · '+approx(l)+l.year+' · '+l.source+
        (l.area!=null?' · '+fmt(l.area)+'\u00a0ha':'');
    }else if(loaded){
      draw(c,null,true);
      legend.textContent=t('Sense contorn proper al vol','Sin contorno cercano al vuelo','No outline close to the flight date');
    }
    make.disabled=false;
    if(running){
      if(j===frames.length-1)stop();
      else {
        if(photoMode)request(urlFor(frames[j+1].flight));
        timer=setTimeout(()=>show(j+1),2400);
      }
    }
  }
  function renderStory(f,asset){
    const c=document.createElement('canvas');
    c.width=W;c.height=1920;
    const g=c.getContext('2d');
    const ink='#bdeaff',white='#ffffff';
    const bg=g.createLinearGradient(0,0,W,1920);
    bg.addColorStop(0,'#071f39');bg.addColorStop(.39,'#114773');bg.addColorStop(.67,'#092749');bg.addColorStop(1,'#0c365a');
    g.fillStyle=bg;g.fillRect(0,0,W,1920);
    const text=(s,x,y,px,weight=700,color=white,width=960)=>{
      g.fillStyle=color;
      do{g.font=weight+' '+px+'px system-ui, sans-serif';px--;}while(g.measureText(s).width>width&&px>16);
      g.fillText(s,x,y,width);
    };
    if(logo.complete&&logo.naturalWidth)g.drawImage(logo,60,204,72,72);
    text('La neu en xifres',logo.naturalWidth?150:60,256,42);
    g.fillStyle='#bdeaff66';g.fillRect(60,305,960,2);
    const lat=sites[i][4],lon=sites[i][5];
    const location=fmt(+lat.toFixed(3))+'° N   '+fmt(Math.abs(+lon.toFixed(3)))+'° '+(lon<0?t('O','O','W'):'E');
    g.textAlign='right';text(location,1020,251,31,500,ink,404);g.textAlign='left';
    text(name(f.l),54,426,110);
    const what=asset?t('Ortofoto','Ortofoto','Aerial photo'):t('Perímetre de gel','Perímetro de hielo','Ice outline');
    text(what+' · '+f.label,60,508,62,700,ink);
    g.fillStyle='#bdeaff66';g.fillRect(0,558,W,724);
    g.save();g.translate(0,560);g.beginPath();g.rect(0,0,W,H);g.clip();
    if(asset)g.drawImage(asset.img,0,0,W,H);
    draw(g,f.l,!!asset,f.dash,asset?.view);
    g.restore();
    const l=f.l;
    if(l){
      const metric=l.area!=null?fmt(l.area)+'\u00a0ha':t('Contorn aproximat','Contorno aproximado','Approximate outline');
      text(metric+' · '+l.year,58,1382,78);
    }else text(t('Glaceres del Pirineu','Glaciares del Pirineo','Pyrenean glaciers'),58,1382,74);
    let y=1435;
    if(f.dash){text(t('Traç discontinu · Referència d’una altra data','Trazo discontinuo · Referencia de otra fecha','Dashed line · Outline from a different date'),60,y,30,600,ink);y+=43;}
    if(asset){text(photoSource(f)+(f.flight[2]===null?' · '+recentFr:''),60,y,29,500);y+=41;}
    if(l)text(credits[l.source]||l.source,60,y,28,500);
    g.fillStyle='#bdeaff66';g.fillRect(60,1560,960,2);
    text(t('Compara totes les glaceres del Pirineu','Compara todos los glaciares del Pirineo','Compare all Pyrenean glaciers'),60,1636,47);
    text('laneuenxifres.cat',60,1705,45,700,ink);
    g.textAlign='right';
    text(t('Disseny','Diseño','Design')+' · CC BY 4.0',1020,1700,28,500,ink,370);
    return c;
  }
  function citations(f,asset){
    const rows=[];
    if(asset)rows.push([photoSource(f)+(asset.view?t(' · Còpia 02.01.2027',' · Copia 02.01.2027',' · Retrieved 02.01.2027'):''),isFr()?'https://www.etalab.gouv.fr/licence-ouverte-open-licence/':'https://www.ign.es/web/ign/portal/politica-datos']);
    // La gràfica compara només superfícies publicades. L'ordre dels inventaris
    // es manté encara que el mapa mostri un altre moment de la sèrie.
    if(f.l&&f.l.area==null){
      const historic=f.l.source;
      const link=historic==='Marti'?'https://doi.org/10.5194/tc-9-1773-2015':
        'https://www.miteco.gob.es/es/atencion-al-ciudadano/aviso-legal.html';
      rows.push([f.l.year+' · '+credits[historic],link]);
    }
    for(const l of layers.filter(l=>l.area!=null)){
      const date=l.year===2000?'09.09.2000':l.year===2011?'01.10.2011':t('Estiu 2023','Verano 2023','Summer 2023');
      rows.push([date+' · '+credits[l.source],'https://doi.org/'+ctx.doi[l.year]]);
    }
    return rows;
  }
  function infographic(f,asset,rows){
    const page=document.createElement('canvas');
    page.width=1440;page.height=1800;
    const g=page.getContext('2d');
    const ink='#092749',white='#ffffff',soft='#48637b',blue='#116b9c',ice='#9de8fe';
    const box=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
    function text(value,x,y,size,weight=600,color=ink,max=1260,right=false){
      g.textAlign=right?'right':'left';g.fillStyle=color;
      do{g.font=weight+' '+size--+'px system-ui, sans-serif'}while(g.measureText(value).width>max&&size>17);
      g.fillText(value,x,y,max);
    }
    box(0,0,1440,1800,white);
    const grad=g.createLinearGradient(0,0,1440,820);
    grad.addColorStop(0,ink);grad.addColorStop(1,'#125787');
    box(0,0,1440,920,grad);
    text('LA NEU EN XIFRES',90,72,30,750,ice);
    text(t('Glaceres del Pirineu','Glaciares del Pirineo','Pyrenean glaciers'),1350,72,32,600,white,740,true);
    box(90,99,1260,2,'#bdeaff60');
    text(name(f.l),86,201,96,780,white,824);
    text(f.label,1350,199,76,700,ice,415,true);
    g.save();
    g.translate(90,242);g.scale(1260/W,1260/W);g.textAlign='left';
    g.beginPath();g.rect(0,0,W,H);g.clip();
    if(asset)g.drawImage(asset.img,0,0,W,H);
    draw(g,f.l,!!asset,f.dash,asset?.view);
    g.restore();
    const l=f.l;
    const label=asset?t('Ortofoto','Ortofoto','Aerial photo')+' · '+(f.flight[2]===null?recentFr:f.label):'';
    const outline=l?(l.area==null?t('Contorn aproximat','Contorno aproximado','Approximate outline'):t('Perímetre','Perímetro','Outline'))+' '+l.year+' · '+l.source:'';
    text([label,outline].filter(Boolean).join('     /     '),90,1134,33,640,ink);
    box(90,1169,1260,2,'#ccdfe8');
    const data=layers.filter(l=>l.area!=null),max=Math.max(...data.map(l=>l.area));
    const a=data[0],b=data[data.length-1],delta=(b.area/a.area-1)*100;
    text(t('Superfície de gel','Superficie de hielo','Ice area')+(i===3?' · '+name(a):''),90,1233,46,760,ink,710);
    text(a.year+'–'+b.year+'    '+(delta<0?'−':'+')+fmt(Math.abs(Math.round(delta*10)/10))+' %',1350,1232,42,720,blue,530,true);
    data.forEach((v,j)=>{
      const y=1292+j*61;
      text(v.year,90,y,34,740);
      text(v.source==='RGI'?'RGI 6.0':v.source,212,y,31,590,soft,200);
      box(425,y-25,705,23,'#deedf3');
      box(425,y-25,705*v.area/max,23,blue);
      text(fmt(v.area)+' ha',1350,y,35,740,ink,210,true);
    });
    text(t('Els inventaris poden delimitar i agrupar el gel de manera diferent.',
      'Los inventarios pueden delimitar y agrupar el hielo de forma distinta.',
      'Inventories may map and group the ice differently.'),90,1475,27,500,soft);
    box(0,1510,1440,290,'#ecf5f9');
    rows.forEach(([s],n)=>text(s,90,1550+n*35,25,520,ink));
    box(90,1712,1260,2,'#c7dae7');
    text('laneuenxifres.cat/glaceres.html#fonts',90,1761,28,730,ink,750);
    text(t('Disseny','Diseño','Design')+' · CC BY 4.0',1350,1761,26,550,soft,500,true);
    return page;
  }
  const asBlob=(c,type='image/png')=>new Promise((resolve,reject)=>
    c.toBlob(blob=>blob?resolve(blob):reject(new Error(type)),type,.96));
  // PDF A4 amb la il·lustració a la part superior i crèdits seleccionables.
  // El JPEG s'incorpora directament, les cites i les URI són objectes PDF.
  async function pdf(page,rows,f){
    const picture=document.createElement('canvas');
    picture.width=page.width;picture.height=1510;
    picture.getContext('2d').drawImage(page,0,0);
    const jpg=await asBlob(picture,'image/jpeg');
    const bytes=s=>new TextEncoder().encode(s);
    const hex=s=>'<'+Array.from(s,c=>{
      const n={'’':146,'–':150,'—':151,'−':45,'‘':145}[c]||c.charCodeAt(0);
      return (n<=255?n:63).toString(16).padStart(2,'0');
    }).join('')+'>';
    const objects=[null,null,null,null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      ['<< /Type /XObject /Subtype /Image /Width 1440 /Height 1510 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.size+' >>\nstream\n',jpg,'\nendstream']];
    objects[0]='<< /Type /Catalog /Pages 2 0 R >>';
    objects[1]='<< /Type /Pages /Kids [3 0 R] /Count 1 >>';
    const annot=[];
    let stream='q 541 0 0 567.30 27 248 cm /Im0 Do Q\n';
    function line(text,y,sz,url=null){
      stream+=(url?'0.04 0.30 0.48':'0.04 0.16 0.29')+' rg BT /F1 '+sz+' Tf 33 '+y+' Td '+hex(text)+' Tj ET\n';
      if(!url)return;
      const id=objects.push('<< /Type /Annot /Subtype /Link /Rect [33 '+(y-4)+' 562 '+(y+sz+1)+'] /Border [0 0 0] /A << /S /URI /URI '+hex(url)+' >> >>');
      annot.push(id+' 0 R');
    }
    line(t('Fonts i llicències','Fuentes y licencias','Sources and licences')+'  /  '+name(f.l)+' · '+f.label,221,14);
    rows.forEach(([s,url],j)=>line(s,197-j*18,9.3,url));
    line('GLIMS · NSIDC  /  '+t('Condicions de citació','Condiciones de cita','Citation instructions'),107,9.3,'https://www.glims.org/About/citations.html');
    const url='https://laneuenxifres.cat/'+t('','es/','en/')+'glaceres.html';
    line(t('Fonts dels perímetres i dels vols','Fuentes de los perímetros y vuelos','Outline and imagery sources')+'  /  '+url.slice(8)+'#fonts-vols',88,9.3,url+'#fonts-vols');
    line('La neu en xifres · '+t('Disseny i adaptació','Diseño y adaptación','Design and adaptation')+' · CC BY 4.0',57,10,'https://creativecommons.org/licenses/by/4.0/');
    line(t('Obre la seqüència interactiva','Abre la secuencia interactiva','Open the interactive sequence')+'  /  laneuenxifres.cat',38,10,
      url+'#explora-gel/imatges/'+i+'?mode='+(f.flight?'vol':'gel')+'&frame='+(f.flight?frame:layers.indexOf(f.l)));
    objects[2]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 6 0 R >> /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots ['+annot.join(' ')+'] >>';
    objects[3]='<< /Length '+bytes(stream).length+' >>\nstream\n'+stream+'endstream';
    const parts=[],offsets=[];
    let size=0;
    function write(part){
      const chunk=typeof part==='string'?bytes(part):part;
      parts.push(chunk);size+=chunk.size??chunk.length;
    }
    write('%PDF-1.4\n%âãÏÓ\n');
    objects.forEach((o,j)=>{
      offsets.push(size);
      write((j+1)+' 0 obj\n');
      if(Array.isArray(o))o.forEach(write);else write(o);
      write('\nendobj\n');
    });
    const pos=size,count=objects.length+1;
    write('xref\n0 '+count+'\n0000000000 65535 f \n');
    offsets.forEach(n=>write(String(n).padStart(10,'0')+' 00000 n \n'));
    write('trailer\n<< /Size '+count+' /Root 1 0 R >>\nstartxref\n'+pos+'\n%%EOF\n');
    return new Blob(parts,{type:'application/pdf'});
  }
  // Els navegadors sense gravador MP4 poden descartar fotogrames amb VP8
  // en temps real. El còdec WebP natiu també produeix fotogrames clau VP8.
  // El contenidor WebM en conserva un per data, amb durada i índex explícits.
  async function webmSlides(sequence,assets,valid){
    const c=document.createElement('canvas');
    c.width=720;c.height=1280;
    const g=c.getContext('2d',{alpha:false}),interval=2400;
    const word=n=>new Uint8Array([n>>>24,n>>>16,n>>>8,n]);
    function element(id,...parts){
      const body=new Blob(parts);
      const key=word(id);
      // VINT de quatre octets per a la longitud de cada element EBML.
      return new Blob([key.slice(key.findIndex(Boolean)),word(0x10000000+body.size),body]);
    }
    const num=(id,value)=>element(id,word(value));
    const duration=new DataView(new ArrayBuffer(8));
    duration.setFloat64(0,sequence.length*interval);
    const header=element(0x1a45dfa3,num(0x4286,1),num(0x42f7,1),num(0x42f2,4),num(0x42f3,8),
      element(0x4282,'webm'),num(0x4287,2),num(0x4285,2));
    const info=element(0x1549a966,num(0x2ad7b1,1000000),element(0x4489,duration),
      element(0x4d80,'La neu en xifres'),element(0x5741,'La neu en xifres'));
    const tracks=element(0x1654ae6b,element(0xae,num(0xd7,1),num(0x73c5,1),num(0x83,1),
      element(0x86,'V_VP8'),num(0x23e383,interval*1000000),element(0xe0,num(0xb0,c.width),num(0xba,c.height))));
    const clusters=[],cues=[];
    let offset=info.size+tracks.size;
    for(const [j,f] of sequence.entries()){
      if(!valid())return null;
      g.drawImage(renderStory(f,assets[j]),0,0,c.width,c.height);
      const w=(640-(sequence.length-1)*6)/sequence.length;
      for(let k=0;k<sequence.length;k++){
        g.fillStyle=k<=j?'#9de8fe':'#426588';g.fillRect(40+k*(w+6),1177,w,5);
      }
      const image=await asBlob(c,'image/webp');
      if(image.type!=='image/webp')return null;
      const data=new DataView(await image.arrayBuffer());
      let payload;
      for(let pos=12;pos+8<data.byteLength;){
        const len=data.getUint32(pos+4,true);
        if(data.getUint32(pos)===0x56503820){payload=image.slice(pos+8,pos+8+len);break}
        pos+=8+len+(len%2);
      }
      if(!payload||!valid())return null;
      const cluster=element(0x1f43b675,num(0xe7,j*interval),element(0xa3,new Uint8Array([0x81,0,0,0x80]),payload));
      cues.push(element(0xbb,num(0xb3,j*interval),element(0xb7,num(0xf7,1),num(0xf1,offset))));
      clusters.push(cluster);offset+=cluster.size;
      progress.value=(j+1)/sequence.length;
    }
    const segment=element(0x18538067,info,tracks,...clusters,element(0x1c53bb6b,...cues));
    return new Blob([header,segment],{type:'video/webm'});
  }
  // Una imatge per data observada. Només s'anima la barra de progrés.
  // El navegador tria un còdec natiu, sense enviar fitxers a cap servidor.
  function record(sequence,assets,type){
    return new Promise((resolve,reject)=>{
      const movieCanvas=document.createElement('canvas');
      movieCanvas.width=720;movieCanvas.height=1280;
      const g=movieCanvas.getContext('2d',{alpha:false});
      // Amb VP8 per programari, una freqüència baixa deixa prou temps per
      // codificar les fotos de tots els vols, fins i tot en un mòbil modest.
      const webm=type.includes('webm');
      const stream=movieCanvas.captureStream(webm?6:20);
      let rec,clock,done=false;
      const parts=[];
      function end(error){
        if(done)return;
        done=true;
        clearInterval(clock);
        if(rec?.state==='recording')rec.stop();
        stream.getTracks().forEach(track=>track.stop());
        cancelMovie=null;
        if(error||!parts.length)reject(error||new Error('MediaRecorder'));
        else resolve(new Blob(parts,{type:(rec.mimeType||type).split(';')[0]}));
      }
      try{
        rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3700000});
        rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
        rec.onerror=e=>end(e.error||new Error('MediaRecorder'));
        rec.onstop=()=>end();
        cancelMovie=()=>end(new DOMException('Cancel','AbortError'));
        const interval=2400;
        let shown=-1,started=0;
        function tick(){
          try{
            if(shown<0||performance.now()-started>=interval){
              if(++shown===sequence.length){
                clearInterval(clock);
                rec.stop();
                return;
              }
              const slide=renderStory(sequence[shown],assets[shown]);
              g.drawImage(slide,0,0,720,1280);
              started=performance.now();
              notice.textContent=t('Gravant','Grabando','Recording')+' · '+(shown+1)+' / '+sequence.length+' · '+sequence[shown].label;
            }
            const position=shown+(performance.now()-started)/interval;
            progress.value=position/sequence.length;
            const gap=6,w=(640-gap*(sequence.length-1))/sequence.length;
            for(let k=0;k<sequence.length;k++){
              const x=40+k*(w+gap);
              g.fillStyle='#426588';g.fillRect(x,1177,w,5);
              g.fillStyle='#9de8fe';g.fillRect(x,1177,w*Math.min(1,Math.max(0,position-k)),5);
            }
          }catch(e){end(e)}
        }
        if(webm)rec.start(500);else rec.start();
        clock=setInterval(tick,webm?165:50);tick();
      }catch(e){end(e)}
    });
  }
  function clean(){
    ++exportId;
    cancelMovie?.();
    if(storyUrl)URL.revokeObjectURL(storyUrl);
    storyUrl=null;shareFile=null;
    movie.pause();movie.removeAttribute('src');movie.load();
    preview.removeAttribute('src');link.removeAttribute('href');
    progress.hidden=preview.hidden=movie.hidden=controls.hidden=true;
    notice.textContent='';
  }
  stage.addEventListener('close',()=>{if(!stage.open)clean()});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&stage.open&&!progress.hidden){
      clean();
      notice.textContent=t('S’ha aturat la gravació. Mantén aquesta pestanya oberta i torna-ho a provar.',
        'Se ha detenido la grabación. Mantén esta pestaña abierta y vuelve a intentarlo.',
        'Recording stopped. Keep this tab visible and try again.');
    }
  });
  function createStory(){
    stop();
    stage.showModal();
    generate('story');
  }
  async function generate(key){
    clean();
    const id=exportId;
    const valid=()=>stage.open&&id===exportId;
    const video=key==='video',poster=key==='poster',sheet=key==='pdf';
    for(const b of formats.children)b.setAttribute('aria-pressed',String(b.dataset.format===key));
    notice.textContent=t('Preparant el fitxer…','Preparando el archivo…','Preparing file…');
    try{
      let blob,extension,description,label,warning='',posterPreview;
      if(video){
        const type=window.MediaRecorder&&canvas.captureStream&&
          ['video/mp4;codecs=avc1.42E01F','video/webm;codecs=vp8','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported?.(m));
        if(!type){
          notice.textContent=t('Aquest navegador no pot gravar vídeo. Pots descarregar la infografia, la story o el PDF.',
            'Este navegador no puede grabar vídeo. Puedes descargar la infografía, la historia o el PDF.',
            'This browser cannot record video. You can download the infographic, story or PDF.');
          return;
        }
        let sequence=frames,assets=[];
        progress.hidden=false;
        progress.removeAttribute('value');
        if(photoMode){
          notice.textContent=t('Carregant els vols…','Cargando los vuelos…','Loading imagery…');
          if(loaded?.cors)assets=await Promise.all(sequence.map(f=>request(urlFor(f.flight))));
          if(!valid())return;
          if(!assets.length||!assets.every(a=>a?.cors)){
            assets=await Promise.all([localFlight(0),localFlight(frames.length-1)]);
            if(!valid())return;
            if(assets.every(Boolean)){
              sequence=[frames[0],frames.at(-1)];
              warning=t('El vídeo inclou els dos vols de l’arxiu local.','El vídeo incluye los dos vuelos del archivo local.','Video includes the two flights in the local archive.');
            }else{
              sequence=layers.map(l=>({l,label:String(l.year)}));assets=[];
              warning=t('No es poden exportar els vols. El vídeo mostra només perímetres.',
                'No se pueden exportar los vuelos. El vídeo muestra solo perímetros.',
                'Flights cannot be exported. This video shows outlines only.');
            }
          }
        }
        if(document.hidden)throw new Error('hidden');
        if(type.includes('webm')){
          try{blob=await webmSlides(sequence,assets,valid)}catch(_){}
          if(!valid())return;
        }
        if(!blob)blob=await record(sequence,assets,type);
        if(!valid())return;
        extension=blob.type.includes('mp4')?'mp4':'webm';
        label=sequence[0].label+'–'+sequence.at(-1).label;
        description=extension.toUpperCase()+' · 720 × 1280 · ≈ '+fmt(sequence.length*2.4)+' s';
      }else{
        const selected=frames[frame];
        let f=selected,asset=loaded?.cors?loaded:null;
        function fallback(){
          const l=selected.l||layers[layers.length-1];
          f={l,label:String(l.year)};asset=null;
          warning=t('No es pot exportar el vol. El fitxer mostra el perímetre de ',
            'No se puede exportar el vuelo. El archivo muestra el perímetro de ',
            'This flight cannot be exported. The file shows the outline for ')+f.label+'.';
        }
        if(photoMode&&!asset){
          asset=await localFlight(frame);
          if(!valid())return;
          if(asset)warning=t('Còpia de l’arxiu local.','Copia del archivo local.','Local archive copy.');
          else fallback();
        }
        async function render(){
          const rows=citations(f,asset);
          const graphic=poster||sheet?infographic(f,asset,rows):renderStory(f,asset);
          if(sheet)posterPreview=graphic.toDataURL('image/jpeg',.8);
          return sheet?pdf(graphic,rows,f):asBlob(graphic);
        }
        try{blob=await render()}
        catch(error){
          if(!asset||!valid())throw error;
          fallback();blob=await render();
        }
        if(!valid())return;
        label=f.label;extension=sheet?'pdf':'png';
        description=sheet?t('PDF · A4 amb cites enllaçades','PDF · A4 con citas enlazadas','PDF · A4 with linked citations'):
          poster?'PNG · 1440 × 1800':'PNG · 1080 × 1920';
      }
      const fileName=(sites[i][0]+'_'+label+(poster?t('_infografia','_infografia','_infographic'):'')).replace(/\s+/g,'_')+'.'+extension;
      const alt='La neu en xifres · '+sites[i][0]+' · '+label;
      storyUrl=URL.createObjectURL(blob);
      if(video){
        movie.setAttribute('aria-label',alt);
        movie.src=storyUrl;movie.hidden=false;
      }else{
        preview.alt=alt;preview.src=posterPreview||storyUrl;
        preview.hidden=false;
      }
      link.href=storyUrl;link.download=fileName;
      download.nodeValue=t('Descarrega ','Descarga ','Download ')+extension.toUpperCase();
      share.hidden=true;
      if(typeof File==='function'&&navigator.share){
        try{
          shareFile=new File([blob],fileName,{type:blob.type});
          share.hidden=!navigator.canShare?.({files:[shareFile]});
        }catch(_){}
      }
      notice.textContent=[warning,description].filter(Boolean).join(' ');
      controls.hidden=false;
    }catch(_){
      if(valid())notice.textContent=video?
        t('No s’ha pogut gravar. Mantén la pestanya oberta i torna-ho a provar.',
          'No se ha podido grabar. Mantén la pestaña abierta y vuelve a intentarlo.',
          'Recording failed. Keep this tab visible and try again.'):
        t('No s’ha pogut crear el fitxer.','No se ha podido crear el archivo.','Could not create the file.');
    }finally{
      if(valid())progress.hidden=true;
    }
  }
  function update(index){
    if(i===index||!sites[index])return;
    if(stage.open)stage.close();
    i=Number(index);
    select.value=String(i);
    cache.clear();
    prepare();changeMode(photoMode);
  }
  if('IntersectionObserver' in window){
    new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting){active=false;stop();return;}
      if(!active&&photoMode&&!loaded){active=true;show(frame);}
      else active=true;
    },{rootMargin:'180px'}).observe(root);
  }else active=true;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  update(ctx.index??0);
  update.pause=()=>{stop();if(stage.open)stage.close()};
  update.state=()=>({mode:photoMode?'vol':'gel',frame});
  update.restore=p=>{
    stop();
    if(stage.open)stage.close();
    if(p.has('mode')&&(p.get('mode')==='vol')!==photoMode)changeMode(p.get('mode')==='vol');
    if(p.has('frame')&&frames[+p.get('frame')])show(+p.get('frame'));
  };
  return update;
};
