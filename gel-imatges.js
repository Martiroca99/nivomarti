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
  const make=button(actions,t('Crea una story','Crea una historia','Create a story'),createStory);
  icon(make,'M7 2H17Q19 2 19 4V20Q19 22 17 22H7Q5 22 5 20V4Q5 2 7 2Z M10 18H14 M9 10H15 M12 7V13');
  const meta=el(aside,'div','gi-meta');
  meta.setAttribute('aria-live','polite');
  const stat=el(aside,'div','gi-values');
  mode.after(stat);
  const legend=el(meta,'strong');
  const source=el(meta,'span');
  const explanation=el(aside,'div','gi-note');
  const stage=el(root,'dialog','gi-story');
  const toolbar=el(stage,'div','gi-toolbar');
  const title=el(toolbar,'strong','',t('Story · 9∶16','Historia · 9∶16','Story · 9∶16'));
  title.id='gi-story-title';
  stage.setAttribute('aria-labelledby',title.id);
  button(toolbar,t('Tanca','Cerrar','Close'),()=>stage.close());
  icon(toolbar.querySelector('button'),'M6 6 18 18 M6 18 18 6');
  const preview=el(stage,'img');
  const notice=el(stage,'div','gi-notice');
  notice.setAttribute('role','status');
  const controls=el(stage,'div','gi-actions');
  const link=el(controls,'a','gi-primary',t('Descarrega PNG','Descarga PNG','Download PNG'));
  const share=button(controls,t('Comparteix','Compartir','Share'),async()=>{
    if(!shareFile)return;
    try{await navigator.share({files:[shareFile]});}
    catch(e){if(e.name!=='AbortError')notice.textContent=t('Descarrega el PNG per compartir-lo.','Descarga el PNG para compartirlo.','Download the PNG to share it.');}
  });
  icon(link,'M12 3V16 M7 11 12 16 17 11 M4 17V21H20V17');
  icon(share,'M12 16V3 M7 8 12 3 17 8 M7 12H4V21H20V12H17');
  const logo=new Image();
  logo.src='img/app/icona.svg';
  let i=-1,frames=[],frame=0,layers=[],bounds,photoMode=false,running=false,timer,active=false;
  let generation=0,loaded=null,storyUrl=null,shareFile=null;
  const cache=new Map();
  const isFr=()=>sites[i][1]==='FR';
  const name=layer=>i===3&&layer?.area!=null?t('Maladeta oriental','Maladeta oriental','Eastern Maladeta'):sites[i][0];
  const photoSource=()=>isFr()?'© IGN France · Géoplateforme':'© IGN España · PNOA histórico · CC BY 4.0';
  const credits={
    GLIMS:'GLIMS / NSIDC · IPE-CSIC · doi:10.7265/N5V98602',
    RGI:'RGI Consortium (2017) · RGI 6.0 · doi:10.7265/N5-RGI-60',
    CryoPyr:'Izagirre et al. (2024) · CryoPyr · CC BY 4.0 · doi:10.5281/zenodo.24463239',
    ERHIN:'ERHIN · MITECO',MITECO:'Pérez-Alberti (2019) · MITECO',Marti:'Marti et al. (2015) · CC BY 3.0 · doi:10.5194/tc-9-1773-2015'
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
  function draw(c,l,withPhoto,dashed){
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
          const x=W*(lon-bounds.x)/bounds.dx,y=H*(bounds.y-lat)/bounds.dy;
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
    const metres=bounds.dy*111100;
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
      return {label:flight[0],flight,l:close?l:null,dash:!!close&&l.flight!==id};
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
        source.textContent=photoSource();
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
    g.save();g.translate(0,560);
    if(asset)g.drawImage(asset.img,0,0,W,H);
    draw(g,f.l,!!asset,f.dash);
    g.restore();
    const l=f.l;
    if(l){
      const metric=l.area!=null?fmt(l.area)+'\u00a0ha':t('Contorn aproximat','Contorno aproximado','Approximate outline');
      text(metric+' · '+l.year,58,1382,78);
    }else text(t('Glaceres del Pirineu','Glaciares del Pirineo','Pyrenean glaciers'),58,1382,74);
    let y=1440;
    if(f.dash){text(t('Traç discontinu · Referència d’una altra data','Trazo discontinuo · Referencia de otra fecha','Dashed line · Outline from a different date'),60,y,30,600,ink);y+=43;}
    if(asset){text(photoSource(),60,y,29,500);y+=41;}
    if(l)text(credits[l.source]||l.source,60,y,28,500);
    g.fillStyle='#bdeaff66';g.fillRect(60,1560,960,2);
    text(t('Compara totes les glaceres del Pirineu','Compara todos los glaciares del Pirineo','Compare all Pyrenean glaciers'),60,1636,47);
    text('laneuenxifres.cat',60,1705,45,700,ink);
    return c;
  }
  function clean(){
    if(storyUrl)URL.revokeObjectURL(storyUrl);
    storyUrl=null;shareFile=null;
    preview.removeAttribute('src');link.removeAttribute('href');
  }
  stage.addEventListener('close',clean);
  async function createStory(){
    stop();make.disabled=true;
    const seq=generation;
    try{
      const frameData=frames[frame];
      const svgFrame=frameData.l||layers[layers.length-1];
      let image=loaded&&loaded.cors?loaded:null;
      const asPNG=c=>new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG')),'image/png'));
      const vector=()=>asPNG(renderStory({label:String(svgFrame.year),l:svgFrame},null));
      let blob;
      if(image){
        try{blob=await asPNG(renderStory(frameData,image));}
        catch(_){image=null;blob=await vector();}
      }else blob=await vector();
      if(seq!==generation)return;
      clean();
      const label=image?frameData.label:svgFrame.year;
      const fileName=(sites[i][0]+'_'+label).replace(/\s+/g,'_')+'.png';
      preview.alt='La neu en xifres · '+sites[i][0]+' · '+label;
      storyUrl=URL.createObjectURL(blob);
      preview.src=link.href=storyUrl;
      link.download=fileName;
      if(typeof File==='function')shareFile=new File([blob],fileName,{type:blob.type});
      share.hidden=!(shareFile&&navigator.share&&navigator.canShare?.({files:[shareFile]}));
      notice.textContent=photoMode&&!image?
        t('No es pot exportar el vol. La story mostra el perímetre de ','No se puede exportar el vuelo. La historia muestra el perímetro de ','The flight cannot be exported. The story shows the outline for ')+label+'.':
        'PNG · 1080 × 1920';
      stage.showModal();
    }catch(_){
      if(seq===generation)source.textContent=t('No s’ha pogut crear el PNG.','No se ha podido crear el PNG.','PNG creation failed.');
    }finally{if(seq===generation)make.disabled=false;}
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
  update.pause=stop;
  update.state=()=>({mode:photoMode?'vol':'gel',frame});
  update.restore=p=>{
    stop();
    if(p.has('mode')&&(p.get('mode')==='vol')!==photoMode)changeMode(p.get('mode')==='vol');
    if(p.has('frame')&&frames[+p.get('frame')])show(+p.get('frame'));
  };
  return update;
};
