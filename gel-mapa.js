/* El mapa general i les visites comparteixen el mateix motor i les fonts de les fitxes.
   Les càmeres segueixen l'extensió de cada conjunt de dades. No s'interpolen fronts. */
window.gelVisita=function(ctx){
  'use strict';
  const {root,el,t,button,link,fmt,sites,sectors,tools,go,changed}=ctx;
  const h=window.gelArxiu(t);
  const primary=[0,3,2,1];
  const colors=['#ffdb68','#68eeff','#ff78b7'];
  const line=el(root,'div','gv-layout');
  const box=el(line,'div','gel-atles gv-box');
  const viewport=el(box,'div','gx-map');
  viewport.setAttribute('role','region');
  const aside=el(line,'div','gv-text');
  const card=el(aside,'div','gv-card');
  const status=el(card,'div','gv-status');
  const heading=el(card,'h3');
  const story=el(card,'p');
  const legend=el(card,'div','gv-legend');
  card.setAttribute('aria-live','polite');
  const actions=el(aside,'div','gv-actions');
  const trips=el(aside,'div','gv-trips');
  const entries=el(root,'div','ge-actions');
  const refs=el(root,'div','gx-links g-fonts');
  const map=window.L&&window.fonsGel?window.fonsGel({box,root:viewport,add:el,button,t}).map:null;
  let idx=ctx.index,step=0,local,all=false,group,frame;
  const guided=t('Visita guiada','Visita guiada','Guided tour');
  const overview=t('Tot el Pirineu','Todo el Pirineo','All Pyrenees');
  const focus=t('Centra','Centrar','Recenter');
  const lastYear=()=>sectors[idx][2023]?2023:2011;
  const noMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const toPoints=polys=>polys.map(p=>p.map(line=>line.map(([x,y])=>[y,x])));
  const historic=i=>i===2?[h.ossoue1850]:i===1?[h.marbore]:h.arcs[i];
  const date=i=>i===2?'≈1850':i===1?'1874':t('Morrenes','Morrenas','Moraines');
  const fly=(bounds,animate=true)=>{
    if(!map)return;
    map.stop();
    const opts={padding:[24,24],maxZoom:all?11:16.5,animate:false};
    if(animate&&map.getZoom()!=null&&!noMotion.matches&&!root.hidden){
      map.flyToBounds(bounds,{...opts,animate:true,duration:.85});
    }else map.fitBounds(bounds,opts);
  };
  if(map){
    group=L.layerGroup().addTo(map);
    map.createPane('gvPhoto').style.zIndex='235';
    const bar=box.querySelector('.ga-bases');
    button(bar,overview,()=>{all=true;step=0;draw(true)});
    button(bar,focus,()=>{all=false;draw(true)});
    map.on('moveend',()=>{showLocal();changed()});
    bar.addEventListener('click',showLocal);
  }else{
    el(viewport,'p','gx-note',t('Mapa no disponible','Mapa no disponible','Map unavailable'));
  }
  function showLocal(){
    viewport.classList.remove('gv-ready');
    if(!local||!map)return;
    const visible=!all&&map.getZoom()<=16.5&&box.querySelector('.ga-switch button')?.getAttribute('aria-pressed')==='true';
    if(visible&&!map.hasLayer(local))local.addTo(map);
    if(!visible&&map.hasLayer(local))map.removeLayer(local);
    if(visible&&local.getElement()?.naturalWidth&&local.getBounds().contains(map.getCenter()))viewport.classList.add('gv-ready');
  }
  function key(text,color){
    const row=el(legend,'span','',text);
    row.style.setProperty('--swatch',color);
  }
  function geometry(points,color,dash,open=false){
    if(!map)return;
    const style={weight:3,interactive:false,fillOpacity:open?0:.18,dashArray:dash||null};
    const draw=open?L.polyline:L.polygon;
    draw(points,{...style,weight:5,color:'#081a30',opacity:.8,fill:false}).addTo(group);
    const front=draw(points,{...style,color}).addTo(group);
    frame.extend(front.getBounds());
  }
  function move(n){step=n;all=false;draw(true)}
  function draw(animate=false){
    const i=idx,s=sectors[i],last=lastYear(),name=sites[i][0];
    const record=ctx.items.find(v=>v[9]===i);
    for(const node of [legend,actions,trips,entries,refs])node.replaceChildren();
    map?.stop();group?.clearLayers();local?.remove();
    local=null;
    heading.textContent=all?overview:i===3&&![1,2].includes(step)?ctx.name(i):name;
    viewport.setAttribute('aria-label',heading.textContent);
    status.textContent=step?guided+' · '+step+' / 4':all?sites.length+' '+t('sectors','sectores','sectors'):ctx.massNames[record[2]];
    story.textContent=all?t('Tria un punt per veure el gel del sector i explorar-ne la història.','Selecciona un punto para ver el hielo del sector y explorar su historia.','Select a point to explore the ice and its history.'):h.stories[i];
    if(all&&map){
      frame=L.latLngBounds(sites.map(v=>v.slice(4,6)));
      sites.forEach((v,j)=>{
        const m=L.marker(v.slice(4,6),{title:v[0],alt:v[0],icon:L.divIcon({className:'gv-marker',iconSize:[25,25]})});
        m.addTo(group).bindTooltip(v[0]).on('click',()=>choose(j,0));
        m.getElement().setAttribute('aria-label',v[0]);
      });
    }else if(!all){
      if(map){
        frame=L.latLngBounds([]);
        const extra=h.contexts[i];
        const [south,west,north,east]=extra||h.boxes[i];
        local=L.imageOverlay(h.assets+(extra?'circ-'+i:'vol-'+i+'-1')+'.webp',[[south,west],[north,east]],{pane:'gvPhoto',interactive:false}).on('load',showLocal);
      }
      if(step===1){
        if(map)frame.extend(h.boxes[i].slice(0,2)).extend(h.boxes[i].slice(2));
        story.textContent=[
          t('Busca la cresta del sud. Sota la punta Oliveras es va separar una porció de gel el 2006.','Busca la cresta sur. Bajo la punta Oliveras se separó una porción de hielo en 2006.','Find the southern ridge. A patch of ice split off below Punta Oliveras in 2006.'),
          t('Busca els dos replans de la cara nord. Una franja de roca separa el gel superior de l’inferior.','Busca los dos rellanos de la cara norte. Una franja de roca separa el hielo superior del inferior.','Look for two ledges on the north face. A band of rock separates the upper and lower ice.'),
          t('Segueix la vall cap a l’est. La glacera baixava pel fons de la vall i hi va deixar cordons de roques.','Sigue el valle hacia el este. El glaciar descendía por el fondo del valle y dejó cordones de rocas.','Follow the valley eastwards. As the glacier flowed along its floor, it left ridges of rock.'),
          t('Fixa’t en la Torre Cordier. Durant els anys noranta, el gel es va separar en dos cossos en aquest punt.','Fíjate en la Torre Cordier. En los años noventa el hielo se separó en dos cuerpos en este punto.','Look for Torre Cordier. The ice split into two bodies here in the 1990s.')
        ][i];
      }else if(step===2){
        geometry(historic(i),colors[0],'8 6',i!==2);key(date(i),colors[0]);
        story.textContent=i===2?t('El contorn reconstruït a partir de les morrenes ocupava unes 112,6 ± 10 ha cap al 1850.','El contorno reconstruido a partir de las morrenas ocupaba unas 112,6 ± 10 ha hacia 1850.','The ice covered about 112.6 ± 10 ha around 1850, according to the moraine reconstruction.'):
          i===1?t('El mapa de Schrader de 1874 també inclou el Cilindre i el Marboré. La línia s’interromp on el mapa no permet seguir-la.','El mapa de Schrader de 1874 incluye también el Cilindro y Marboré. La línea se interrumpe donde el mapa no permite seguirla.','Schrader’s 1874 map also includes Cilindro and Marboré. The line stops where the original is obscured.'):
          t('En groc, les morrenes de la Petita Edat de Gel. Són trams orientatius. No en deduïm una superfície.','En amarillo, las morrenas de la Pequeña Edad de Hielo. Son tramos orientativos. No deducimos un área.','Yellow marks approximate sections of Little Ice Age moraines. They cannot provide an area.');
        link(refs,i===2?'Marti et al. (2015) · CC BY 3.0':i===1?'Schrader · López-Moreno et al. (2016) · CC BY 3.0':'ERHIN · MITECO',i===2?h.source+11:i===1?h.article(10,681,2016,4):h.moraineURL);
      }else{
        const years=step===3?[2000,2011]:[last];
        for(const y of years){
          const color=y===last&&step!==3?colors[2]:y===2000?colors[0]:colors[1];
          geometry(toPoints(s[y].polys),color,y===2000?'6 5':'');
          key(y+' · '+fmt(s[y].ha)+' ha',color);
          link(refs,...h.layerSources[y]);
        }
        if(step===3)story.textContent=i===3?t('A partir del 2000 seguim només la Maladeta oriental. Observa on se separen els dos traçats.','Desde 2000 seguimos solo la Maladeta oriental. Observa dónde se separan los dos trazados.','From 2000 we follow Eastern Maladeta alone. Find where the outlines diverge.'):
          t('Compara el traç discontinu del 2000 amb el blau del 2011. Les fonts utilitzen criteris de delimitació diferents.','Compara la línea discontinua del 2000 con la azul de 2011. Las fuentes aplican criterios de delimitación distintos.','Compare the dashed 2000 line with the blue 2011 line. The surveys use different mapping methods.');
        if(step===4)story.textContent=h.stories[i]+' '+t('En rosa, el sector del 2023.','En rosa, el sector de 2023.','Pink shows the sector in 2023.');
        if(!s[2023])story.textContent=ctx.missing;
      }
      if(i===4)link(refs,...h.archivePairs[4].credits[0]);
      for(const row of ctx.items.filter(v=>v[9]===i))link(refs,'OPCC · '+row[0],ctx.linkFor(row));
      for(const [who,url] of h.aerialCredit(sites[i][1]==='FR'))link(refs,who,url);
      button(entries,t('Viatge en el temps','Viaje en el tiempo','Time travel'),()=>go('viatge',i));
      button(entries,t('Fitxa','Ficha','Profile'),()=>go('fitxa',i,{id:record[0]}));
      button(entries,t('Ortofotos','Ortofotos','Aerials'),()=>ctx.jump(i));
    }
    if(step){
      button(actions,t('Enrere','Atrás','Back'),()=>move(step-1));
      button(actions,step<4?t('Següent','Siguiente','Next'):t('Acaba','Termina','Finish'),()=>move((step+1)%5));
      if(step<4)button(entries,t('Surt de la visita','Sal de la visita','Exit tour'),()=>move(0));
    }else if(primary.includes(i)&&!all)button(actions,guided,()=>move(1));
    el(trips,'strong','',t('Visites guiades','Visitas guiadas','Guided tours'));
    const row=el(trips,'div');
    for(const j of primary)button(row,sites[j][0],()=>choose(j,1)).setAttribute('aria-pressed',String(i===j&&!!step));
    const a=link(entries,t('Atles de perímetres','Atlas de perímetros','Outline atlas'),'#atlas');a.className='gx-btn';
    link(refs,t('Fonts i precisió','Fuentes y precisión','Sources & accuracy'),'#fonts-mapes');
    if(map){map.invalidateSize({pan:false});fly(frame,animate);showLocal()}
    changed();
  }
  function choose(i,n){
    if(idx!==i)ctx.select(i);
    move(n);
  }
  function update(i){idx=i;step=0;all=false;draw()}
  update.state=()=>({pas:step,...(all?{tot:1}:{}),...tools.mapState(map,box)});
  update.restore=p=>{
    const v=Number(p.get('pas'));
    step=primary.includes(idx)&&Number.isInteger(v)&&v>0&&v<=4?v:0;
    all=!!map&&!step&&p.get('tot')==='1';
    draw();tools.restoreMap(map,box,p);showLocal();
  };
  update.pause=()=>map?.stop();
  update.resume=()=>map?.invalidateSize({pan:false});
  if(!ctx.params)draw();
  return update;
};
