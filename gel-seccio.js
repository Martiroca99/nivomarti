/* Transectes locals. Un únic model de relleu per sector i interseccions independents
   amb cada inventari. La figura 4 es presenta intacta sota una finestra de retall. */
window.gelSeccio=function(ctx){
  'use strict';
  const {root,el,t,link,button,fmt,sectors,name,sites,source,doi,article}=ctx;
  const path='dades/gel-seccio/';
  const study=path+'izagirre-2024-fig4.jpg';
  const cc='https://creativecommons.org/licenses/by/4.0/';
  const m=n=>Number.isFinite(n)?fmt(n).replace('-','−')+' m':'—';
  const years=[2000,2011,2023];
  const colors={2000:'#ffd46f',2011:'#56eedb',2023:'#ff87bf'};
  const profileTitle=t('Perfil del terreny','Perfil del terreno','Terrain profile');
  const mapTitle=t('Canvi de gruix','Cambio de espesor','Thickness change');
  const top=el(root,'div','gx-subhead gs-top');
  const heading=el(top,'h3');
  const tabs=el(top,'div','gs-tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label',t('Tipus de vista','Tipo de vista','View'));
  const modes=[profileTitle,mapTitle].map((label,id)=>button(tabs,label,()=>{if(mode!==id){mode=id;render();ctx.changed();}}));
  const body=el(root,'div','gs-body');
  const refs=el(root,'div','gx-links g-fonts');
  let i=ctx.index??0, mode=0, year=2023, point=null, data, request, redraw, version=0;
  function svg(parent,tag,attrs,text){
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    attr(node,attrs);
    if(text!=null)node.textContent=text;
    parent.append(node);
    return node;
  }
  function attr(node,attrs){
    for(const key in attrs)node.setAttribute(key,attrs[key]);
  }
  function svgPlot(parent,label,box){
    return svg(parent,'svg',{viewBox:box,role:'img','aria-label':label});
  }
  function sourceLinks(available){
    for(const y of available)link(refs,source[y]+' '+y,'https://doi.org/'+doi[y]);
    if(available.includes(2023))link(refs,'Izagirre et al. (2024) · CryoPyr / IPE-CSIC',article);
    link(refs,'MDT05 · IGN España / scne.es','https://centrodedescargas.cnig.es/CentroDescargas/');
    link(refs,'CC BY 4.0',cc);
    link(refs,'RGE ALTI® · IGN France','https://geoservices.ign.fr/rgealti');
    link(refs,'Licence Ouverte 2.0','https://www.etalab.gouv.fr/licence-ouverte-open-licence/');
  }
  async function render(){
    const token=++version;
    redraw=null;
    modes.forEach((b,id)=>b.setAttribute('aria-pressed',String(mode===id)));
    heading.textContent=name(i);
    body.replaceChildren();
    refs.replaceChildren();
    link(refs,t('Fonts','Fuentes','Sources'),'#fonts');
    if(mode){thickness();return;}
    if(!data){
      const msg=el(body,'p','gx-note',t('Carregant el perfil…','Cargando el perfil…','Loading profile…'));
      try{
        request??=fetch(path+'perfils.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json();});
        data=await request;
      }catch{
        request=null;
        if(token!==version)return;
        msg.textContent=t('No s’ha pogut carregar el perfil.','No se ha podido cargar el perfil.','Unable to load the profile.');
        button(body,t('Torna-ho a provar','Reintentar','Retry'),render);
        return;
      }
      if(token!==version)return;
      msg.remove();
    }
    const p=data[i];
    if(!p||!p.stretches||!p.elevation?.length){
      el(body,'p','gx-note',t('Perfil no disponible.','Perfil no disponible.','Profile unavailable.'));
      return;
    }
    profile(p);
  }

  function profile(p){
    const {stretches,length,elevation}=p;
    const available=years.filter(y=>stretches[y]&&sectors[i][y]);
    if(!available.includes(year))year=available.at(-1);
    point=Math.max(0,Math.min(length,point??Math.round(length/2)));
    const grid=el(body,'div','gs-profile');
    const chart=el(grid,'div','gs-chart');
    const map=el(grid,'div','gs-locator');
    const mapSVG=svgPlot(map,t('Traçat A–B i límits de gel','Trazado A–B y límites del hielo','A–B transect and ice outlines'),'0 0 500 350');
    const [,,,,lat,lon]=sites[i];
    const xy=([x,y])=>[p.offset[0]+(x-lon)*p.scale[0]/p.ratio,p.offset[1]-(y-lat)*p.scale[1]/p.ratio];
    const A=xy(p.a), B=xy(p.b);
    svg(mapSVG,'path',{d:p.contours,stroke:'#739ac1',opacity:.43,'stroke-width':1.3,fill:'none'});
    const outlines={};
    for(const y of available){
      const d=sectors[i][y].polys.flat().map(ring=>'M'+ring.map(pt=>xy(pt).map(v=>v.toFixed(1)).join(',')).join(' ')+'Z').join('');
      outlines[y]=svg(mapSVG,'path',{d,stroke:colors[y],fill:colors[y],'fill-rule':'evenodd','stroke-linejoin':'round'});
    }
    for(const [w,color] of [[6,'#05203c'],[2.8,'white']]){
      svg(mapSVG,'line',{x1:A[0],x2:B[0],y1:A[1],y2:B[1],stroke:color,'stroke-width':w});
    }
    [A,B].forEach(([cx,cy],j)=>{
      svg(mapSVG,'circle',{cx,cy,r:14,fill:'#fff',stroke:'#0b2f52','stroke-width':2});
      svg(mapSVG,'text',{x:cx,y:cy+6,fill:'#0b2f52','text-anchor':'middle','font-size':18,'font-weight':750},'AB'[j]);
    });
    const mapDot=svg(mapSVG,'circle',{r:8,fill:'white',stroke:'#06284c','stroke-width':4});
    svg(mapSVG,'path',{d:'M24 13L15 41 24 35 33 41Z',fill:'#fff'});
    svg(mapSVG,'text',{x:24,y:61,fill:'#fff','font-size':18,'text-anchor':'middle'},'N');
    const bar=[500,250,100,50,25,10].find(v=>v<=p.ratio*122);
    svg(mapSVG,'path',{d:'M18 328v7h'+bar/p.ratio+'v-7',stroke:'white','stroke-width':3,fill:'none'});
    svg(mapSVG,'text',{x:18,y:321,fill:'white','font-size':17},m(bar));
    const read=el(chart,'div','gs-read');
    const distance=el(read,'strong'),height=el(read,'strong');
    const plot=el(chart,'div','gs-plot');
    const range=el(chart,'input','gs-range');
    range.type='range';range.min='0';range.max=String(length);range.step='1';
    range.setAttribute('aria-label',t('Distància des d’A','Distancia desde A','Distance from A'));
    const controls=el(chart,'div','gs-years');
    const btns={};
    for(const y of available){
      const len=stretches[y].reduce((sum,[a,b])=>sum+b-a,0);
      const b=button(controls,'',()=>{year=y;highlight();ctx.changed();});
      b.style.setProperty('--year',colors[y]);
      el(b,'strong','',String(y));el(b,'span','',m(len));
      b.setAttribute('aria-label',y+' · '+source[y]+' · '+m(len));
      btns[y]=b;
    }
    let marker,dot,rows={},ice={},px,py,plotWidth;
    const interpolate=d=>{
      const v=d/length*(elevation.length-1),k=Math.min(Math.floor(v),elevation.length-2);
      return elevation[k]+(v-k)*(elevation[k+1]-elevation[k]);
    };
    function highlight(){
      for(const y of available){
        const selected=y===year;
        attr(outlines[y],{'stroke-width':selected?3.5:1.55,'fill-opacity':selected?.27:0,'stroke-dasharray':selected?'none':'6 4'});
        btns[y].setAttribute('aria-pressed',String(selected));
        if(rows[y])rows[y].setAttribute('opacity',selected?'1':'.72');
        if(ice[y])ice[y].setAttribute('visibility',selected?'visible':'hidden');
      }
      // Només canvia l'ordre dels contorns, sempre per sota del tall A–B.
      mapSVG.insertBefore(outlines[year],mapSVG.querySelector('line'));
    }
    function track(){
      range.value=String(point);
      const z=interpolate(point);
      const f=point/length;
      distance.textContent='A + '+m(point);
      height.textContent=t('Cota','Cota','Elevation')+' ≈ '+m(Math.round(z));
      const inside=available.filter(y=>stretches[y].some(([a,b])=>a<=point&&point<=b));
      range.setAttribute('aria-valuetext',distance.textContent+', '+height.textContent+', '+(inside.length?t('gel','hielo','ice')+' '+inside.join(', '):t('fora dels contorns','fuera de los contornos','outside the outlines')));
      attr(mapDot,{cx:A[0]+f*(B[0]-A[0]),cy:A[1]+f*(B[1]-A[1])});
      if(marker){
        attr(marker,{transform:'translate('+px(point)+' 0)'});
        attr(dot,{cx:px(point),cy:py(z)});
      }
    }
    range.oninput=()=>{point=+range.value;track();};
    range.onchange=()=>ctx.changed();
    function locate(e){
      const bounds=plot.getBoundingClientRect();
      if(!bounds.width)return;
      point=Math.round(Math.min(1,Math.max(0,((e.clientX-bounds.left)/bounds.width*plotWidth-48)/(plotWidth-64)))*length);
      track();
    }
    plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);locate(e);};
    plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))locate(e);};
    plot.onpointerup=()=>ctx.changed();
    mapSVG.onclick=e=>{
      const matrix=mapSVG.getScreenCTM();
      if(!matrix)return;
      const loc=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const dx=B[0]-A[0],dy=B[1]-A[1];
      const f=((loc.x-A[0])*dx+(loc.y-A[1])*dy)/(dx*dx+dy*dy);
      point=Math.round(Math.max(0,Math.min(1,f))*length);
      track();ctx.changed();
    };
    redraw=()=>{
      const W=plot.clientWidth;
      if(W===plotWidth||!W)return;
      plotWidth=W;
      const H=225;
      const step=Math.max(...elevation)-Math.min(...elevation)>390?200:100;
      const low=Math.floor(Math.min(...elevation)/step)*step,high=Math.ceil(Math.max(...elevation)/step)*step;
      px=d=>48+(W-64)*d/length;
      py=z=>15+118*(high-z)/(high-low);
      plot.replaceChildren();
      const svgP=svgPlot(plot,profileTitle+' · '+name(i)+' · A–B · '+m(length),'0 0 '+W+' '+H);
      const label=(x,y,text,anchor='end')=>svg(svgP,'text',{x,y,fill:'#dfedff','font-size':12,'text-anchor':anchor},text);
      for(let z=low;z<=high;z+=step){
        label(41,py(z)+4,fmt(z));
        svg(svgP,'line',{x1:48,x2:W-16,y1:py(z),y2:py(z),stroke:'#486782','stroke-dasharray':'3 3'});
      }
      const d='M'+elevation.map((z,k)=>px(k*length/(elevation.length-1)).toFixed(2)+','+py(z).toFixed(2)).join(' ');
      svg(svgP,'path',{d:d+'V137H48Z',fill:'#326493'});
      svg(svgP,'path',{d,stroke:'#c8edff','stroke-width':2.4,fill:'none','stroke-linejoin':'round'});
      label(48,154,'A','start');label(W-16,154,'B');
      label(px(length/2),154,m(length),'middle');
      rows={};ice={};
      available.forEach((y,k)=>{
        const Y=165+k*20;
        label(41,Y+9,String(y));
        svg(svgP,'rect',{x:48,y:Y,width:W-64,height:10,rx:2,fill:'#304e6c'});
        rows[y]=svg(svgP,'g',{fill:colors[y]});
        ice[y]=svg(svgP,'g',{stroke:colors[y],'stroke-linejoin':'round','stroke-width':4,fill:'none'});
        for(const [a,b] of stretches[y]){
          svg(rows[y],'rect',{x:px(a),y:Y,width:px(b)-px(a),height:10,rx:1.5});
          const ds=elevation.map((_,j)=>j*length/(elevation.length-1)).filter(v=>v>a&&v<b);
          const seg=[a,...ds,b].map(v=>px(v).toFixed(2)+','+py(interpolate(v)).toFixed(2));
          svg(ice[y],'path',{d:'M'+seg.join(' ')});
        }
      });
      marker=svg(svgP,'path',{d:'M0 4V137M0 161V'+(157+available.length*20),stroke:'white','stroke-width':1.5,'stroke-dasharray':'4 3'});
      dot=svg(svgP,'circle',{r:5,stroke:'#082844','stroke-width':2,fill:'white'});
      highlight();track();
    };
    redraw();highlight();track();
    el(body,'p','gs-hint',t('Mou el cursor pel tall A–B. Cada franja indica on hi havia gel i quants metres del tall cobria. Tria un any per ressaltar-ne el límit.',
      'Mueve el cursor por el corte A–B. Cada franja indica dónde había hielo y cuántos metros del corte cubría. Elige un año para resaltar el límite.',
      'Move along A–B. Each band shows where ice intersected the line and how many metres it covered. Choose a year to highlight its outline.'));
    if(!available.includes(2023))el(body,'p','gx-note',ctx.missing);
    const note=el(body,'details','gs-info');
    el(note,'summary','',t('Com es llegeix el perfil?','¿Cómo se lee el perfil?','How to read the profile'));
    el(note,'p','',t('Fem servir el mateix relleu per a tots els anys, amb mostres cada 7 m aproximadament i corbes de nivell cada 100 m. Les cotes són orientatives i poden diferir de les dels inventaris. Les distàncies són horitzontals i l’escala vertical s’ajusta a la pantalla.',
      'Usamos el mismo relieve para todos los años, con muestras cada 7 m aproximadamente y curvas de nivel cada 100 m. Las cotas son orientativas y pueden diferir de las de los inventarios. Las distancias son horizontales y la escala vertical se adapta a la pantalla.',
      'All years share a terrain model sampled roughly every 7 m, with 100 m contours. Elevations are approximate and may differ from inventory heights. Distances are horizontal and the vertical scale adjusts to the screen.'));
    el(note,'p','',t('Les franges sumen els trams dins de cada perímetre, sense comptar els buits. No mesuren el gruix ni el moviment del gel. ',
      'Las franjas suman los tramos dentro de cada perímetro, sin contar los huecos. No miden el espesor ni el movimiento del hielo. ',
      'Bands sum all sections inside each outline, excluding gaps. They do not measure ice thickness or flow. ')+ctx.periodNote);
    sourceLinks(available);
  }

  // [left, top, width, height]. The two shared perspectives keep their common
  // north arrow and scale. The JPEG is the original image embedded in the paper.
  const plates=[
    [[0,3],1055,49,930,493],[[1],525,49,528,493],[[2],0,49,521,493],
    [[4],821,624,407,393],[[5],1236,624,411,393],[[6],1654,624,331,393],
    [[17,7],303,624,504,393],[[8],0,1025,514,381],[[9],554,1025,536,381],
    [[11],0,624,300,393]
  ];
  const palette=['#aeabd6','#fff','#f8b3b6','#d74b4c','#ed3895','#bd1b88','#580b3f','#2f0f24'];
  function thickness(){
    const plate=plates.find(([ids])=>ids.includes(i));
    const grid=el(body,'div','gs-thick');
    const visual=el(grid,'div','gs-visual');
    const side=el(grid,'div','gs-side');
    const jump=n=>ctx.select(n);
    const caption=t('Mitjana de la glacera','Media del glaciar','Glacier mean');
    if(plate){
      const [pair,x,y,w,h]=plate;
      const title=el(visual,'div','gs-maphead');
      el(title,'strong','',mapTitle+' · 2020–2023');
      const zoom=button(title,'',()=>enlarge(!expanded));
      const viewport=el(visual,'div','gs-window');
      const figure=el(viewport,'div','gs-photo');
      figure.style.aspectRatio=w+' / '+h;
      figure.style.setProperty('--gs-max','calc(clamp(330px,44vw,496px) * '+w/h+')');
      const img=el(figure,'img');
      img.alt=t('Distribució del canvi de gruix del gel entre el 2020 i el 2023','Distribución del cambio de espesor del hielo entre 2020 y 2023','Spatial distribution of ice thickness change from 2020 to 2023')+' · '+pair.map(name).join(' / ');
      img.style.cssText='width:'+198500/w+'%;left:'+(-x*100/w)+'%;top:'+(-y*100/h)+'%';
      img.onerror=()=>{
        viewport.hidden=zoom.hidden=true;
        const row=el(visual,'div','gx-links');
        link(row,t('Obre el mapa a l’estudi original','Abre el mapa en el estudio original','Open map in the original paper'),article);
      };
      img.src=study;
      let expanded=false;
      function enlarge(flag){
        expanded=flag;
        zoom.setAttribute('aria-pressed',String(flag));
        zoom.textContent=flag?t('Ajusta','Ajustar','Fit'):t('Amplia','Ampliar','Zoom in');
        viewport.classList.toggle('gs-large',flag);
        viewport.tabIndex=flag?0:-1;
        if(flag){
          requestAnimationFrame(()=>{
            const mid=pair.length===1?.5:pair.indexOf(i)===0?.27:.78;
            viewport.scrollLeft=viewport.scrollWidth*mid-viewport.clientWidth/2;
            viewport.scrollTop=(viewport.scrollHeight-viewport.clientHeight)/2;
          });
        }
      }
      enlarge(false);
      if(pair.length===2){
        const row=el(visual,'div','gs-pair');
        pair.forEach((n,j)=>{
          const b=button(row,(j?'':'← ')+name(n)+(j?' →':''),()=>jump(n));
          b.setAttribute('aria-pressed',String(n===i));
        });
      }
      const legend=el(visual,'div','gs-legend');
      el(legend,'strong','',t('Canvi acumulat (m)','Cambio acumulado (m)','Total change (m)'));
      const scale=el(legend,'div','gs-scale');
      palette.forEach(color=>{el(scale,'span').style.backgroundColor=color;});
      const ticks=el(legend,'div','gs-ticks');
      [5,1,0,-1.5,-3,-5,-7.5,-10,-20].forEach(z=>el(ticks,'span','',(z>0?'+':'')+fmt(z).replace('-','−')));
      el(visual,'p','gs-hint',t('Els colors mostren el canvi dins del perímetre del 2020. El porpra fosc indica les pèrdues més grans. La línia negra delimita el gel del 2023. La fletxa assenyala el nord.',
        'Los colores muestran el cambio dentro del perímetro de 2020. El morado oscuro indica las mayores pérdidas. La línea negra delimita el hielo de 2023. La flecha indica el norte.',
        'Colours show change within the 2020 outline. Dark purple indicates the greatest losses. The black line outlines the ice in 2023. The arrow points north.'));
      if(i===1)el(visual,'p','gx-note',t('Al Mont Perdut, el relleu va impedir que l’escàner làser observés el sector inferior dret.',
        'En Monte Perdido, el relieve impidió que el escáner láser observara el sector inferior derecho.',
        'At Monte Perdido, terrain blocked the laser scanner’s view of the lower right area.'));
      const stat=el(side,'div','gs-stat');
      el(stat,'span','',caption+' · 2020–2023');
      el(stat,'strong','',m(sectors[i].thickness));
      el(stat,'small','',name(i));
      el(side,'p','gs-hint',t('És el canvi al llarg de tres anys. El mapa és una vista frontal publicada i no permet consultar valors puntuals.',
        'Es el cambio a lo largo de tres años. El mapa es una vista frontal publicada y no permite consultar valores puntuales.',
        'This is the change over three years. The published frontal view does not provide point readings.'));
    }else{
      grid.classList.add('gs-missing');
      el(visual,'strong','',mapTitle+' · 2020–2023');
      el(visual,'p','gs-hint',t('L’estudi no publica un mapa de canvi de gruix per a aquest sector. Tria una de les 12 glaceres amb mesures o consulta el perfil del terreny.',
        'El estudio no publica un mapa del cambio de espesor para este sector. Elige uno de los 12 glaciares con mediciones o consulta el perfil del terreno.',
        'The study does not report thickness changes for this sector. Choose one of the 12 surveyed glaciers or view the terrain profile.'));
      button(visual,profileTitle,()=>modes[0].click());
    }
    const nav=el(side,'div','gs-nav');
    el(nav,'strong','',t('Glaceres amb mapa','Glaciares con mapa','Available maps'));
    const list=el(nav,'div','gs-list');
    for(const n of plates.flatMap(([ids])=>ids).sort((a,b)=>a-b)){
      const b=button(list,name(n),()=>jump(n));
      b.setAttribute('aria-pressed',String(n===i));
    }
    link(refs,'© Izagirre et al. (2024) · '+t('p. 7 i fig. 4','p. 7 y fig. 4','p. 7 and fig. 4'),article);
    link(refs,'CC BY 4.0',cc);
    link(refs,t('Figura completa · vista retallada per sector','Figura completa · vista recortada por sector','Full figure · cropped by sector'),study);
  }
  function update(n){
    if(!sites[n]||+n===i)return;
    i=+n;point=null;year=2023;
    render();
  }
  if('ResizeObserver' in window)new ResizeObserver(()=>redraw?.()).observe(body);
  else window.addEventListener('resize',()=>redraw?.());
  update.state=()=>mode?{vista:'gruix'}:{vista:'perfil',any:year,...(point==null?{}:{punt:point})};
  update.restore=params=>{
    mode=params.get('vista')==='gruix'?1:0;
    year=years.includes(+params.get('any'))?+params.get('any'):2023;
    const d=params.get('punt');
    point=d&&/^\d{1,5}$/.test(d)?+d:null;
    return render();
  };
  if(ctx.params)update.restore(ctx.params);
  else render();
  return update;
};
