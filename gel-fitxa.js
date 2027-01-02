/* Fitxes de l'inventari OPCC. Una fitxa pot representar només una part del sector cartografiat. */
window.gelFitxa = function(ctx){
  'use strict';
  const {root,el,t,button,link,items,sites,massNames,fmt,sectors,category,linkFor,tools,changed}=ctx;
  let record,map,shape,showOutline,selectedYear;
  const first=i=>items.find(row=>row[9]===i);
  const title=el(root,'div','gx-subhead gf-header');
  const label=el(title,'label','',t('Aparell glacial','Aparato glaciar','Ice body'));
  const picker=el(title,'select','gx-select');
  picker.id=label.htmlFor='gf-inventory';
  massNames.forEach((name,m)=>{
    const g=el(picker,'optgroup');g.label=name;
    for(const [id,n] of items.filter(r=>r[2]===m))g.append(new Option(id+' · '+n,id));
  });
  const body=el(root,'div','gf-body');
  const values=el(body,'div','gf-data');
  const box=el(body,'div','gel-atles gf-box');
  const canvas=el(box,'div','gx-map');canvas.setAttribute('role','region');
  const later=el(root,'div','gf-later');
  const action=el(root,'div','ge-actions');
  const refs=el(root,'div','gx-links g-fonts');
  const gis=el(root,'div');
  const area=x=>fmt(x)+'\u00a0ha';
  const refYear=y=>typeof y==='number'?y:String(y).match(/2005/)?t('ja el 2005','ya en 2005','by 2005'):'≈\u00a0'+String(y).match(/\d{4}/)?.[0];
  const four=new Map([[0,-2.4],[2,-3.1],[1,-2.3],[6,-1.5]]);
  const report='https://cryopyr.csic.es/2026/10/29/resultados-de-la-monitorizacion-de-los-glaciares-pirenaicos-2025-2026/';
  const palette={2000:'#ffd46f',2011:'#56eedb',2023:'#ff87bf'};
  const compass=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
  function orientation(head,aspect){
    const degrees=compass.indexOf(aspect)*22.5;
    if(degrees<0)return;
    const label=el(head,'div','gf-bearing');
    const dial=el(label,'span');
    dial.style.setProperty('--bearing',degrees+'deg');
    dial.setAttribute('aria-hidden','true');
    el(label,'small','',t('Orientació','Orientación','Aspect'));
    el(label,'strong','',t(aspect,aspect,aspect.replace(/O/g,'W')));
  }

  // Una projecció local, una escala comuna i el mateix enquadrament per a totes
  // les dates. Els anells interiors només són forats, mai polígons addicionals.
  function outlines(i,s,years){
    const [,,,,lat,lon]=sites[i];
    const factor=Math.cos(lat*Math.PI/180);
    const xy=([x,y])=>[(x-lon)*factor,lat-y];
    const points=years.flatMap(y=>s[y].polys.flat(2)).map(xy);
    const xs=points.map(v=>v[0]),ys=points.map(v=>v[1]);
    const xmin=Math.min(...xs),ymin=Math.min(...ys);
    const dx=Math.max(...xs)-xmin,dy=Math.max(...ys)-ymin;
    const k=Math.min(150/dx,78/dy);
    return function(container,y){
      const ns='http://www.w3.org/2000/svg';
      const svg=document.createElementNS(ns,'svg');
      svg.setAttribute('viewBox','0 0 160 88');
      svg.setAttribute('aria-hidden','true');
      for(const poly of s[y].polys){
        const path=document.createElementNS(ns,'path');
        const d=poly.map(ring=>'M'+ring.map(pt=>{
          const [x,z]=xy(pt);
          return (80+(x-xmin-dx/2)*k).toFixed(2)+','+(44+(z-ymin-dy/2)*k).toFixed(2);
        }).join(' ')+'Z').join('');
        path.setAttribute('d',d);
        path.setAttribute('fill-rule','evenodd');
        svg.append(path);
      }
      container.append(svg);
    };
  }
  function series(s,i,sector,years){
    const cap=el(later,'div','gf-series-top');
    el(cap,'h4','',t('Superfície del sector','Superficie del sector','Sector area')+' · '+sector);
    orientation(cap,s.aspect);
    const max=Math.max(...years.map(y=>s[y].ha));
    const figure=el(later,'div','gf-series');
    const glyph=outlines(i,s,years);
    const tiles=new Map();
    for(const y of years){
      const title=y+' · '+ctx.source[y];
      const b=box.hidden?el(figure,'div','gf-sample'):button(figure,'',()=>{showOutline(y);changed();},'gf-sample');
      b.style.setProperty('--gf-date',palette[y]);
      el(b,'strong','gf-time',y);
      el(b,'small','',ctx.source[y]);
      glyph(b,y);
      const track=el(b,'span','gf-bar');
      el(track,'i').style.width=(s[y].ha/max*100)+'%';
      el(b,'b','',area(s[y].ha));
      const n=s[y].polys.length;
      el(b,'small','',n+' '+(n===1?t('polígon','polígono','polygon'):t('polígons','polígonos','polygons')));
      tiles.set(y,b);
      link(refs,title,'https://doi.org/'+ctx.doi[y]);
    }
    const help=el(later,'div','gf-help');
    if(!box.hidden){
      el(help,'p','gx-note',t('Tria un any per veure’n el contorn al mapa. Les siluetes comparteixen escala i tenen el nord a dalt.',
        'Elige un año para ver el contorno en el mapa. Las siluetas comparten escala y tienen el norte arriba.',
        'Choose a year to show its outline on the map. Silhouettes share a scale with north at the top.'));
      showOutline=y=>{
        if(!tiles.has(y)||y===selectedYear)return;
        const initial=selectedYear==null;
        selectedYear=y;
        tiles.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===y)));
        canvas.setAttribute('aria-label',sector+' · '+y);
        shape?.remove();
        shape=L.polygon(s[y].polys.map(poly=>poly.map(ring=>ring.map(([x,z])=>[z,x]))),{
          interactive:false,color:palette[y],weight:2.5,fillColor:'#93e8ff',fillOpacity:.35,attribution:ctx.source[y]+' '+y
        }).addTo(map);
        const sw=box.querySelector('.ga-bases');
        const label=sw.querySelector('.gf-map-label')||el(sw,'span','gf-map-label');
        label.style.setProperty('--gf-date',palette[y]);
        label.textContent=ctx.source[y]+' · '+y;
        map.invalidateSize({pan:false});
        if(initial||!map.getBounds().pad(-.08).contains(shape.getBounds()))map.fitBounds(shape.getBounds(),{padding:[24,24],maxZoom:17,animate:false});
      };
      showOutline(years.at(-1));
    }
    el(help,'p','gx-note',t('El nombre de polígons orienta sobre la fragmentació del gel. No és un recompte de glaceres. Els inventaris apliquen criteris de delimitació diferents.',
      'El número de polígonos orienta sobre la fragmentación del hielo. No es un recuento de glaciares. Los inventarios aplican criterios de delimitación distintos.',
      'The polygon count gives an indication of ice fragmentation. It does not count glaciers. Each inventory uses different mapping criteria.'));
    if(i===3)el(help,'p','gx-note',t('Només s’hi inclou la Maladeta oriental.','Solo se incluye la Maladeta oriental.','Only Eastern Maladeta is included.'));
  }
  function chronology(row){
    const [id,,,,,year]=row;
    const same=items.filter(r=>r[2]===row[2]);
    const date=r=>+(String(r[5]).match(/\d{4}/)?.[0]||0);
    const group=year?same.filter(r=>r[5]).sort((a,b)=>date(a)-date(b)||a[0]-b[0]):same.filter(r=>!r[5]);
    if(group.length<2&&!year)return;
    el(later,'h4','',(year?t('Desaparicions','Desapariciones','Recorded losses'):t('Aparells amb gel el 2024','Aparatos con hielo en 2024','Ice bodies in 2024'))+' · '+massNames[row[2]]);
    if(year)el(later,'p','gx-note',t('L’OPCC indica l’any d’observació o de catalogació. La desaparició es pot haver produït abans.',
      'El OPCC indica el año de observación o catalogación. La desaparición pudo producirse antes.',
      'The OPCC records the year of observation or registration. The ice may have disappeared earlier.'));
    const rail=el(later,'div','gf-rail');
    for(const r of group){
      const b=button(rail,'',()=>change(r),'gf-event');
      b.setAttribute('aria-pressed',String(r[0]===id));
      el(b,'strong','',year?refYear(r[5]):category(r));
      el(b,'span','',r[0]+' · '+r[1]);
      if(year&&typeof r[5]!=='number')b.classList.add('gf-approx');
    }
    link(refs,'Jordi Camins · OPCC','https://criosfera.opcc-ctp.org/ca/origen-de-les-dades/');
  }
  function draw(row){
    const [id,name,m,region,slug,year,old,recent,note,i]=row;
    record=row;selectedYear=null;showOutline=null;
    picker.value=id;
    for(const n of [values,later,action,refs,gis])n.replaceChildren();
    const hero=el(values,'div','gf-hero');
    el(hero,'small','',massNames[m]+' · '+region);
    el(hero,'h3','',name);
    el(hero,'strong','',year?t('Desaparició','Desaparición','Disappearance')+' · '+refYear(year):category(row)+' · OPCC 2024');
    const stats=el(values,'dl','gf-stats');
    function fact(label,value){const d=el(stats,'div');el(d,'dt','',label);el(d,'dd','',value)}
    if(old!=null)fact(t('Petita Edat de Gel','Pequeña Edad de Hielo','Little Ice Age'),area(old));
    if(recent!=null&&!year)fact(id===86?t('Total del massís','Total del macizo','Massif total'):t('Fitxa OPCC · referència recent','Ficha OPCC · referencia reciente','OPCC · recent estimate'),area(recent));
    const s=i==null?null:sectors[i], data=s?.[2023];
    // No atribuir el polígon de la Maladeta oriental a l'occidental.
    const mapped=!!s&&id!==16;
    const multi=mapped&&[1,8].includes(i);
    box.hidden=!mapped;
    body.classList.toggle('gf-single',!mapped);
    if(recent!=null&&!year)el(values,'small','gf-footnote',t('La data de la superfície recent varia segons la fitxa.','La fecha de la superficie reciente varía según la ficha.','Recent area estimates refer to different dates across records.'));
    if(note)el(values,'p','gx-note',note);
    link(refs,t('Fitxa i fotos · OPCC','Ficha y fotos · OPCC','Record and photos · OPCC'),linkFor(row));
    link(refs,t('Fonts i detalls','Fuentes y detalles','Sources and details'),'#fonts');
    if(mapped){
      const sector=ctx.name(i);
      if(multi)el(values,'p','ge-caution',t('El mapa i les mesures següents corresponen a tot el sector de ','El mapa y las medidas siguientes corresponden a todo el sector de ','The map and measurements below cover the entire sector of ')+sector+'.');
      if(!data)el(values,'p','ge-caution',ctx.missing);
      if(window.L&&window.fonsGel){
        if(!map){
          map=window.fonsGel({box,root:canvas,add:el,button,t}).map;
          map.on('moveend',changed);
        }
      }else{
        box.hidden=true;
        body.classList.add('gf-single');
      }
      const years=[2000,2011,2023].filter(y=>s[y]);
      series(s,i,sector,years);
      if(i!==17)link(refs,'Association Moraine · 2023','https://www.asso-moraine.fr/glaciers');
      const info=el(later,'div','gf-measures');
      const metric=(title,val,src)=>{
        const cell=el(info,'div');link(cell,title,src);el(cell,'b','',val);
      };
      // Diferència d’àrea publicada del mateix sector, sempre independent de la fitxa OPCC.
      const start=years[0],end=years.at(-1),delta=s[end].ha-s[start].ha;
      const signed=v=>(v<0?'−':v>0?'+':'')+fmt(Math.abs(v));
      if(s[start].ha>0)metric(t('Canvi de superfície','Cambio de superficie','Area change')+' · '+start+'–'+end,
        signed(Math.round(delta/s[start].ha*1000)/10)+'\u00a0%','#fonts-limits');
      if(data){
        metric(t('Cotes · 2023','Cotas · 2023','Elevation · 2023'),fmt(data.min)+'–'+fmt(data.max)+'\u00a0m','https://doi.org/'+ctx.doi[2023]);
        if(s.thickness!=null)metric(t('Canvi de gruix','Cambio de espesor','Thickness change')+' · 2020–23',signed(s.thickness)+'\u00a0m',ctx.article);
        if(four.has(i))metric(t('Canvi de gruix','Cambio de espesor','Thickness change')+' · 2025–26',signed(four.get(i))+'\u00a0m',report);
        link(refs,'CryoPyr · Izagirre et al. (2024)',ctx.article);
        link(refs,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
        if(four.has(i))link(refs,'IPE-CSIC · 2025–2026',report);
      }
      tools.download(gis,i);
      if(!box.hidden)link(refs,'PNOA · IGN France','#fonts-mapes');
    }else{
      chronology(row);
      el(values,'p','ge-caution',id===16?t('El perímetre CryoPyr correspon només a la Maladeta oriental.','El perímetro CryoPyr corresponde solo a la Maladeta oriental.','The CryoPyr outline applies only to Eastern Maladeta.'):t('Sense sèrie cartogràfica pròpia al visor. Consulta la documentació i les imatges de l’OPCC.','Sin serie cartográfica propia en el visor. Consulta la documentación y las imágenes del OPCC.','No dedicated map series. See OPCC for documentation and imagery.'));
    }
    if(i!=null)button(action,t('Ortofotos','Ortofotos','Aerial photos')+(mapped?'':' · '+sites[i][0]),()=>ctx.jump(i));
    if(mapped){
      button(action,t('Viatge en el temps','Viaje en el tiempo','Time travel'),()=>ctx.go('viatge',i));
      button(action,t('Perfil del terreny','Perfil del terreno','Terrain profile'),()=>ctx.go('seccio',i,{vista:'perfil'}));
      if(s.thickness!=null)button(action,t('Mapa del canvi de gruix','Mapa del cambio de espesor','Thickness change map'),()=>ctx.go('seccio',i,{vista:'gruix'}));
      button(action,t('Compara','Compara','Compare'),()=>ctx.go('compara',i,{ca:i,cb:i===0?2:0,cp:s[2023]?0:2}));
      button(action,t('Animació','Animación','Animation'),()=>ctx.go('imatges',i));
    }
    if(year)button(action,t('Cronologia','Cronología','Timeline'),()=>ctx.go('memoria',ctx.index,{h:'temps',ext:id}));
    else if(mapped&&i!=null)button(action,t('Història','Historia','History'),()=>ctx.go('memoria',i,{h:'sector'}));
  }
  function change(row){
    if(row[9]!=null)ctx.select(row[9]);
    if(record!==row)draw(row);
    changed();
  }
  picker.onchange=()=>change(items[+picker.value-1]);
  const update=i=>draw(first(i));
  update.state=()=>({id:record[0],...(!box.hidden?{any:selectedYear,...tools.mapState(map,box)}:{})});
  update.restore=p=>{
    const row=items.find(r=>r[0]===+p.get('id'));
    if(row&&record!==row)change(row);
    if(!box.hidden){showOutline?.(+p.get('any'));tools.restoreMap(map,box,p);}
  };
  update.resume=()=>{if(!box.hidden)map?.invalidateSize({pan:false})};
  draw(items.find(r=>r[0]===+ctx.params?.get('id'))||first(ctx.index));
  return update;
};
