/* Fitxes de l'inventari OPCC. Una fitxa pot representar només una part del sector cartografiat. */
window.gelFitxa = function(ctx){
  'use strict';
  const {root,el,t,button,link,items,sites,massNames,fmt,sectors,category,linkFor,tools,changed}=ctx;
  let record,map,shape;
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
  const area=x=>fmt(x)+' ha';
  const refYear=y=>typeof y==='number'?y:String(y).match(/2005/)?t('ja el 2005','ya en 2005','by 2005'):'≈ '+String(y).match(/\d{4}/)?.[0];
  const four=new Map([[0,-2.4],[2,-3.1],[1,-2.3],[6,-1.5]]);
  const report='https://cryopyr.csic.es/2026/10/29/resultados-de-la-monitorizacion-de-los-glaciares-pirenaicos-2025-2026/';
  function draw(row){
    const [id,name,m,region,slug,year,old,recent,note,i]=row;
    record=row;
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
      const last=data?2023:2011;
      const sector=ctx.name(i);
      if(multi)el(values,'p','ge-caution',t('El mapa i les mesures següents corresponen a tot el sector de ','El mapa y las medidas siguientes corresponden a todo el sector de ','The map and measurements below cover the entire sector of ')+sector+'.');
      if(!data)el(values,'p','ge-caution',ctx.missing);
      if(window.L&&window.fonsGel){
        if(!map){
          map=window.fonsGel({box,root:canvas,add:el,button,t}).map;
          map.on('moveend',changed);
        }
        canvas.setAttribute('aria-label',sector+' · '+last);
        shape?.remove();
        shape=L.polygon(s[last].polys.map(poly=>poly.map(ring=>ring.map(([x,y])=>[y,x]))),{
          interactive:false,color:'#f75a9a',weight:2.5,fillColor:'#93e8ff',fillOpacity:.35,attribution:ctx.source[last]+' '+last
        }).addTo(map);
        map.invalidateSize({pan:false});map.fitBounds(shape.getBounds(),{padding:[24,24],maxZoom:17,animate:false});
        const sw=box.querySelector('.ga-bases');
        sw.querySelector('.gf-map-label')?.remove();
        el(sw,'span','gf-map-label',ctx.source[last]+' · '+last);
      }else box.hidden=true;
      el(later,'h4','',t('Superfície del sector','Superficie del sector','Sector area')+' · '+sector);
      const years=[2000,2011,2023].filter(y=>s[y]);
      const maximum=Math.max(...years.map(y=>s[y].ha));
      for(const y of years){
        const line=el(later,'div','gf-bar');
        link(line,y+' · '+ctx.source[y],'https://doi.org/'+ctx.doi[y]);
        const track=el(line,'span');
        el(track,'i').style.width=(s[y].ha/maximum*100)+'%';
        el(line,'b','',area(s[y].ha));
      }
      el(later,'p','gx-note',ctx.periodNote);
      if(data){
        const info=el(later,'div','gf-measures');
        const metric=(title,val,src)=>{
          const cell=el(info,'div');link(cell,title,src);el(cell,'b','',val);
        };
        metric(t('Cotes · 2023','Cotas · 2023','Elevation · 2023'),fmt(data.min)+'–'+fmt(data.max)+' m','https://doi.org/'+ctx.doi[2023]);
        if(s.thickness!=null)metric(t('Canvi de gruix','Cambio de espesor','Thickness change')+' · 2020–23',fmt(s.thickness)+' m',ctx.article);
        if(four.has(i))metric(t('Canvi de gruix','Cambio de espesor','Thickness change')+' · 2025–26',fmt(four.get(i))+' m',report);
        link(refs,'CryoPyr · Izagirre et al. (2024)',ctx.article);
      }
      tools.download(gis,i);
    }else{
      el(values,'p','ge-caution',id===16?t('El perímetre CryoPyr correspon només a la Maladeta oriental.','El perímetro CryoPyr corresponde solo a la Maladeta oriental.','The CryoPyr outline applies only to Eastern Maladeta.'):t('Sense sèrie cartogràfica pròpia al visor. Consulta la documentació i les imatges de l’OPCC.','Sin serie cartográfica propia en el visor. Consulta la documentación y las imágenes del OPCC.','No dedicated map series. See OPCC for documentation and imagery.'));
    }
    if(i!=null)button(action,t('Ortofotos','Ortofotos','Aerial photos')+(mapped?'':' · '+sites[i][0]),()=>ctx.jump(i));
    if(mapped){
      button(action,t('Compara','Compara','Compare'),()=>ctx.go('compara',i,{ca:i,cb:i===0?2:0,cp:s[2023]?0:2}));
      button(action,t('Animació','Animación','Animation'),()=>ctx.go('imatges',i));
    }
    if(year)button(action,t('Cronologia','Cronología','Timeline'),()=>ctx.go('memoria',ctx.index,{h:'temps',ext:id}));
    else if(mapped&&[0,1,2,3,7].includes(i))button(action,t('Història','Historia','History'),()=>ctx.go('memoria',i,{h:i===2?'ossoue':'fotos',foto:i}));
  }
  function change(row){
    if(row[9]!=null)ctx.select(row[9]);
    if(record!==row)draw(row);
    changed();
  }
  picker.onchange=()=>change(items[+picker.value-1]);
  const update=i=>draw(first(i));
  update.state=()=>({id:record[0],...(!box.hidden?tools.mapState(map,box):{})});
  update.restore=p=>{
    const row=items.find(r=>r[0]===+p.get('id'));
    if(row&&record!==row)change(row);
    if(!box.hidden)tools.restoreMap(map,box,p);
  };
  update.resume=()=>{if(!box.hidden)map?.invalidateSize({pan:false})};
  draw(items.find(r=>r[0]===+ctx.params?.get('id'))||first(ctx.index));
  return update;
};
