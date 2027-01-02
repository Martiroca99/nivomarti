/* Les còpies locals WMS de la secció Història. EPSG:4326, [sud,oest,nord,est].
   Font, data de consulta i capes a img/glaceres/historia/FONTS.md. */
window.gelParella=function(ctx){
  'use strict';
  const {root,el,button,link,icon,t,fmt,sites,sectors,name,source,doi}=ctx;
  const {boxes,contexts,assets}=window.gelArxiu(t);
  // Una projecció tangent per sector. Els dos mapes comparteixen l'amplada
  // en metres, el desplaçament en metres i el mateix nombre de píxels.
  const W=1080,H=720;
  const models=boxes.map(([s,w,n,e],i)=>{
    const lat=(n+s)/2,lon=(e+w)/2,rad=Math.PI/180,phi=lat*rad;
    const eccentricity2=0.00669437999014,d=1-eccentricity2*Math.sin(phi)**2;
    const dx=6378137*rad*Math.cos(phi)/Math.sqrt(d),dy=6378137*rad*(1-eccentricity2)/d**1.5;
    const paths={};
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(const year of [2000,2011,2023]){
      if(!sectors[i][year])continue;
      const path=paths[year]=new Path2D();
      for(const ring of sectors[i][year].polys.flat()){
        ring.forEach(([x,y],j)=>{
          const u=(x-lon)*dx,v=(lat-y)*dy;
          left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);
          if(j)path.lineTo(u,v);else path.moveTo(u,v);
        });
        path.closePath();
      }
    }
    const width=(e-w)*dx,height=(n-s)*dy;
    const span=Math.max(right-left,(bottom-top)*W/H,240)*1.24;
    // En el mosaic de França, el mateix retall ampli d’Ossoue inclou
    // les Oulettes de Gaube i el Petit Vignemale. No es barregen vols.
    const extra=[7,17].includes(i)?2:i;
    const context=contexts[extra];
    const rect=context&&[(context[1]-lon)*dx,(lat-context[2])*dy,(context[3]-context[1])*dx,(context[2]-context[0])*dy];
    return {paths,width,height,span,extra,rect,cx:(right+left)/2,cy:(bottom+top)/2};
  });
  const years=[2023,2011,2000,0],colors={2000:'#ffd267',2011:'#58edf0',2023:'#ff87c9'};
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  let span,zoom=1,mx=0,my=0,paintId=0,changeId=0;
  let ids=[ctx.index,ctx.index===2?0:2],preferred=2023;
  const header=el(root,'div','gx-subhead gp-head');
  el(header,'h3','',t('Dues glaceres a la mateixa escala','Dos glaciares a la misma escala','Two glaciers at the same scale'));
  const zooms=el(header,'div','gp-zoom');
  function control(label,path,action){
    const b=button(zooms,'',action);
    b.title=label;b.setAttribute('aria-label',label);
    icon(b,path);
    return b;
  }
  const minus=control(t('Allunya','Alejar','Zoom out'),'M5 12H19',()=>magnify(1/1.5));
  const level=el(zooms,'span');
  const plus=control(t('Apropa','Acercar','Zoom in'),'M5 12H19 M12 5V19',()=>magnify(1.5));
  control(t('Restableix la vista','Restablecer vista','Reset view'),'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15 M9 12H15 M12 9V15',reset);
  const bar=el(root,'div','gp-settings');
  const picker=el(bar,'label','gp-inventory',t('Perímetres','Perímetros','Outlines'));
  const inventory=el(picker,'select');
  years.forEach(y=>inventory.add(new Option(y?y+' · '+source[y]:t('Sense línies','Sin líneas','No outlines'),String(y))));
  inventory.onchange=()=>{preferred=+inventory.value;refresh()};
  const help=el(bar,'span','gx-note',t('Arrossega una imatge per moure-les totes dues.','Arrastra una imagen para mover las dos.','Drag either image to move both.'));
  help.id='gp-help';
  el(help,'span','gp-keys',t(' Amb el teclat, mou les imatges amb les fletxes, canvia el zoom amb + i − i torna a la vista inicial amb Inici.',
    ' Con el teclado, mueve las imágenes con las flechas, cambia el zoom con + y − y vuelve a la vista inicial con Inicio.',
    ' Use the arrow keys to pan, + and − to zoom, and Home to reset.'));
  const grid=el(root,'div','gp-grid');
  function field(row,label){
    const wrap=el(row,'label','gp-field');
    el(wrap,'span','',label);
    const sel=el(wrap,'select');
    sel.setAttribute('aria-label',label);
    return sel;
  }
  const names=sites.map((_,i)=>[i,name(i)]).sort((a,b)=>a[1].localeCompare(b[1]));
  const panes=['A','B'].map((letter,k)=>{
    const panel=el(grid,'div','gp-panel');
    const row=el(panel,'div','gp-fields');
    const site=field(row,t('Glacera ','Glaciar ','Glacier ')+letter);
    names.forEach(([i,title])=>site.add(new Option(title,String(i))));
    const flight=field(row,t('Ortofoto ','Ortofoto ','Aerial photo ')+letter);
    const box=el(panel,'div','gp-map');
    const canvas=el(box,'canvas');
    canvas.width=W;canvas.height=H;canvas.tabIndex=0;
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown Plus - Home');
    canvas.setAttribute('aria-describedby',help.id);
    const north=el(box,'span','gp-north','N');
    north.setAttribute('aria-hidden','true');
    const scale=el(box,'span','gp-scale');
    const tick=el(scale,'i'),metres=el(scale,'b');
    const status=el(box,'span','gp-status');
    status.setAttribute('role','status');
    const summary=el(panel,'div','gp-summary');
    const value=el(summary,'strong');
    const credit=el(summary,'span');
    site.onchange=()=>{
      const next=+site.value;
      if(next===ids[1-k])ids[1-k]=ids[k];
      ids[k]=next;
      if(k===0||+panes[0].site.value!==ids[0])ctx.select(ids[0]);
      refresh(true);
    };
    flight.onchange=()=>refresh();
    gestures(canvas);
    return {site,flight,canvas,box,status,credit,value,tick,metres};
  });
  const info=el(root,'p','gx-note gp-info');
  info.setAttribute('role','status');
  const sources=el(root,'div','gx-links g-fonts');
  function load(p,i){
    const fr=sites[i][1]==='FR',recent=p.flight.value!=='0';
    if(i!==p.id){
      p.flight.replaceChildren(new Option(fr?t('IGN recent','IGN actual','Latest IGN'):'2024','1'),new Option(fr?'1950–65':'1956–57','0'));
      p.flight.value=recent?'1':'0';
      p.credit.replaceChildren();
      link(p.credit,fr?'© IGN France · BD ORTHO®':'© IGN España · '+(recent?'PNOA':'AMS')+' · SCNE',
        fr?'https://remonterletemps.ign.fr/':'https://pnoa.ign.es/pnoa-imagen/visualizadores-y-servicios-web');
      p.credit.append(' · ');
      link(p.credit,fr?'Licence Ouverte 2.0':'CC BY 4.0',fr?'https://www.etalab.gouv.fr/licence-ouverte-open-licence/':'https://www.ign.es/web/ign/portal/politica-datos');
    }
    const url=assets+'vol-'+i+'-'+p.flight.value+'.webp';
    if(url===p.url&&!p.retry)return;
    p.retry=false;
    if(!fr)p.credit.firstChild.textContent='© IGN España · '+(recent?'PNOA':'AMS')+' · SCNE';
    p.id=i;p.url=url;p.img=p.background=null;
    const m=models[i];
    if(recent&&m.rect){
      const bg=new Image();
      bg.onload=()=>{if(url===p.url){p.background=bg;p.status.hidden=true;render()}};
      bg.src=assets+'circ-'+m.extra+'.webp';
    }
    const img=new Image();
    p.status.hidden=false;
    p.status.textContent=t('Carregant…','Cargando…','Loading…');
    img.onload=()=>{
      if(url!==p.url)return;
      p.img=img;p.status.hidden=true;render();
    };
    img.onerror=()=>{
      if(url!==p.url)return;
      if(p.background){p.status.hidden=true;return}
      p.status.textContent=t('Ortofoto no disponible','Ortofoto no disponible','Aerial photo unavailable');
      // Conservem l'URL per si el retall de context encara no ha arribat.
      p.retry=true;
    };
    img.src=url;
  }
  function refresh(fit=false){
    const missing=ids.some(i=>!sectors[i][2023]);
    inventory.options[0].disabled=missing;
    inventory.value=String(missing&&preferred===2023?2011:preferred);
    const year=+inventory.value;
    panes.forEach((p,k)=>{
      const i=ids[k];
      p.site.value=String(i);
      load(p,i);
      const label=p.flight.selectedOptions[0].text;
      p.value.hidden=!year;
      p.value.textContent=year?year+' · '+fmt(sectors[i][year].ha)+'\u00a0ha':'';
      p.value.style.setProperty('--gp-line',colors[year]||'transparent');
      p.canvas.setAttribute('aria-label',[name(i),label,p.value.textContent].filter(Boolean).join(' · '));
    });
    const details=[];
    if(year)details.push(t('Les línies mostren el gel de ','Las líneas muestran el hielo de ','Outlines show the ice in ')+year+
      t('. Les dates de les fotos poden ser diferents.','. Las fechas de las fotos pueden ser distintas.','. Photo dates may differ.'));
    if(missing)details.push(t('No hi ha perímetre del 2023 per a ','No hay perímetro de 2023 para ','No 2023 outline is available for ')+ids.filter(i=>!sectors[i][2023]).map(name).join(', ')+'.');
    if(panes.some(p=>sites[p.id][1]==='FR'&&p.flight.value==='1'))details.push(t('El mosaic recent de França combina vols de diferents dates.','El mosaico reciente de Francia combina vuelos de distintas fechas.','The latest French mosaic combines flights from different dates.'));
    details.push(t('La trama marca les zones fora de la foto. Còpies del 2 de gener de 2027.','La trama marca las zonas fuera de la foto. Copias del 2 de enero de 2027.','Hatching marks areas outside the photo. Images retrieved on 2 January 2027.'));
    info.textContent=details.join(' ');
    sources.replaceChildren();
    link(sources,t('Fonts i dates dels vols','Fuentes y fechas de los vuelos','Sources and flight dates'),'#fonts-mapes');
    if(year){
      link(sources,source[year]+' · '+year,'https://doi.org/'+doi[year]);
      if(year===2023)link(sources,'Izagirre et al. (2024)',ctx.article);
      if(year!==2000)link(sources,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
    }
    span=Math.max(...ids.map(i=>models[i].span));
    if(fit)reset();else render();
  }
  function render(){
    const k=W*zoom/span,year=+inventory.value;
    // Evitem perdre cap de les dues fotos en desplaçar-nos a gran augment.
    const limit=axis=>Math.min(...ids.map(i=>models[i][axis]))*.32;
    mx=clamp(mx,-limit('width'),limit('width'));
    my=clamp(my,-limit('height'),limit('height'));
    const metres=[1000,500,200,100,50,20,10,5,2,1].find(m=>m*k<=W*.26);
    for(const p of panes){
      const m=models[p.id],c=p.canvas.getContext('2d');
      c.clearRect(0,0,W,H);c.save();
      c.translate(W/2-(m.cx+mx)*k,H/2-(m.cy+my)*k);
      c.scale(k,k);
      if(p.background)c.drawImage(p.background,...m.rect);
      if(p.img)c.drawImage(p.img,-m.width/2,-m.height/2,m.width,m.height);
      if(year){
        const stroke=clamp(2*W/(p.canvas.clientWidth||480),3.6,8)/k;
        c.lineJoin='round';c.lineWidth=stroke*1.94;c.strokeStyle='#03203cdc';
        c.stroke(m.paths[year]);
        c.lineWidth=stroke;c.strokeStyle=colors[year];
        c.stroke(m.paths[year]);
      }
      c.restore();
      p.tick.style.width=(metres*k*100/W)+'%';
      p.metres.textContent=metres+'\u00a0m';
    }
    level.textContent=fmt(zoom)+'×';
    minus.disabled=zoom<=.75;plus.disabled=zoom>=6;
  }
  function commit(){clearTimeout(changeId);ctx.changed?.()}
  function schedule(){
    if(!paintId)paintId=requestAnimationFrame(()=>{paintId=0;render()});
    clearTimeout(changeId);changeId=setTimeout(commit,160);
  }
  function reset(){zoom=1;mx=my=0;render();commit()}
  function magnify(ratio,x=0,y=0){
    const next=clamp(zoom*ratio,.75,6),delta=span*(1/zoom-1/next);
    mx+=x*delta;my+=y*delta;zoom=next;
    render();commit();
  }
  function gestures(canvas){
    const touches=new Map();
    function point(e){
      const b=canvas.getBoundingClientRect();
      return [(e.clientX-b.left-b.width/2)/b.width,(e.clientY-b.top-b.height/2)/b.width];
    }
    function midpoint(){
      const [a,b=a]=[...touches.values()];
      return [(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])];
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0||touches.size>=2)return;
      canvas.setPointerCapture(e.pointerId);
      touches.set(e.pointerId,point(e));
    };
    canvas.onpointermove=e=>{
      if(!touches.has(e.pointerId))return;
      const [x,y,d]=midpoint();
      touches.set(e.pointerId,point(e));
      const [u,v,len]=midpoint();
      const next=d>.005?clamp(zoom*len/d,.75,6):zoom;
      mx+=span*(x/zoom-u/next);my+=span*(y/zoom-v/next);zoom=next;
      schedule();
    };
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(touches.delete(e.pointerId)){render();commit()}
    };
    canvas.ondblclick=e=>magnify(zoom>=6?1/6:1.75,...point(e));
    canvas.onkeydown=e=>{
      const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(dir){mx+=span*dir[0]/zoom*.08;my+=span*dir[1]/zoom*.08;render();commit()}
      else if(e.key==='Home')reset();
      else if(e.key==='+'||e.key==='=')magnify(1.5);
      else if(e.key==='-')magnify(1/1.5);
      else return;
      e.preventDefault();
    };
  }
  function update(i){
    if(!sites[i]||i===ids[0])return;
    if(i===ids[1])ids[1]=ids[0];
    ids[0]=+i;refresh(true);
  }
  update.state=()=>({b:ids[1],fa:panes[0].flight.value,fb:panes[1].flight.value,year:inventory.value,
    z:+zoom.toFixed(4),x:+mx.toFixed(2),y:+my.toFixed(2)});
  update.restore=p=>{
    const read=(key,fallback)=>p.get(key)?.trim()&&Number.isFinite(+p.get(key))?+p.get(key):fallback;
    const b=read('b',null),year=read('year',2023);
    ids[1]=sites[b]&&b!==ids[0]?b:ids[0]===2?0:2;
    preferred=years.includes(year)?year:2023;
    panes.forEach((pane,k)=>pane.flight.value=p.get(k?'fb':'fa')==='0'?'0':'1');
    zoom=clamp(read('z',1),.75,6);mx=read('x',0);my=read('y',0);refresh();
  };
  update.pause=()=>{clearTimeout(changeId)};
  update.resume=render;
  if(window.ResizeObserver)new ResizeObserver(render).observe(grid);
  refresh();
  return update;
};
