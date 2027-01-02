/* Anàlisi de Canvis. Les superfícies publicades i les calculades amb SIG
   es mostren per separat. Els resultats cartogràfics es llegeixen sota demanda. */
window.gelAnalisi=function(ctx){
  'use strict';
  const {root,box,canvas,map,legend,methods,t,el,link,button,icon,go,name,fmt,sites,sectors,periods,stars}=ctx;
  const years=[2000,2011,2023];
  const slugs='aneto mont-perdut ossoue maladeta-oriental gabietous taillon llardana oulettes-de-gaube seil-de-la-baque tempestades astazou infiernos-central pailla-est la-munia barroude las-neous arcouzan petit-vignemale'.split(' ');
  const path=i=>'glaceres/'+slugs[i]+'.html';
  const lang=document.documentElement.lang.slice(0,2);
  const dec=(v,n=2)=>Number(v).toLocaleString(lang,{minimumFractionDigits:n,maximumFractionDigits:n});
  const signed=(v,n=2)=>(v<0?'−':v>0?'+':'')+dec(Math.abs(v),n);
  const ha=v=>(v>0&&v<.005?'<0.01'.replace('.',lang==='en'?'.':','):fmt(v))+' ha';
  const pct=(s,a,b)=>(s[b].ha/s[a].ha-1)*100;
  const perYear=t('ha/any','ha/año','ha/year');
  const unavailable=t('Sense dades','Sin datos','No data');
  let i=0,k=0,a,b,site,heights,fields;
  const ink=map.createPane('gnLine');
  ink.style.zIndex='435';ink.style.pointerEvents='none';
  const point=L.layerGroup().addTo(map),axis=L.layerGroup().addTo(map);
  const toolbar=el(box,'div','gn-toolbar');
  legend.after(toolbar);
  const hint=t('Toca un punt per consultar els inventaris.','Toca un punto para consultar los inventarios.','Tap a point to check the inventories.');
  el(toolbar,'span','',hint);
  const stages=button(toolbar,'',ctx.toggleStages);
  const labels=[t('Per etapes','Por etapas','By stage'),t('Torna al període','Volver al periodo','Back to period')];
  function stageLabel(on){
    stages.hidden=!site[2023];
    stages.setAttribute('aria-pressed',String(on));
    stages.replaceChildren(document.createTextNode(labels[+on]));
    icon(stages,'M3 9 12 4 21 9 12 14Z M3 13 12 18 21 13 M3 17 12 22 21 17');
    legend.classList.toggle('gn-staged',on);
    condensed.replaceChildren(...[...legend.children].map(node=>node.cloneNode(true)));
    stageMobile.hidden=stages.hidden;stageMobile.textContent=labels[+on];
    stageMobile.setAttribute('aria-pressed',String(on));
  }
  // L'element de mapa original no es recrea en entrar i sortir del mode immersiu.
  const dialog=el(root,'dialog','gn-full');
  const fullName=t('Mapa a pantalla completa','Mapa a pantalla completa','Full screen map');
  const closeName=t('Surt de la pantalla completa','Salir de pantalla completa','Exit full screen');
  dialog.setAttribute('aria-label',fullName);
  const home=document.createComment('mapa de canvis');
  box.before(home);
  const panel=el(canvas,'div','gn-float');
  L.DomEvent.disableClickPropagation(panel);
  panel.addEventListener('click',e=>e.stopPropagation());
  const toggle=button(panel,'',()=>dialog.open?exit():enter(),'gn-expand');
  const badge=el(panel,'div','gn-badge');
  // Al mòbil conservem el control de l'app, el gest amb un dit, el GPS i el botó enrere.
  const keyMobile=el(canvas,'div','gn-mobile-key');
  L.DomEvent.disableClickPropagation(keyMobile);
  keyMobile.addEventListener('click',e=>e.stopPropagation());
  const condensed=el(keyMobile,'div','gn-key');
  const stageMobile=button(keyMobile,'',ctx.toggleStages);

  function labelFull(full){
    toggle.title=full?closeName:fullName;
    toggle.setAttribute('aria-label',toggle.title);
    toggle.replaceChildren();
    icon(toggle,full?'M9 3V9H3 M15 3V9H21 M3 15H9V21 M21 15H15V21':'M3 9V3H9 M15 3H21V9 M3 15V21H9 M15 21H21V15');
  }
  labelFull(false);
  function resize(){
    map.invalidateSize({pan:true,animate:false});
  }
  function enter(){
    if(dialog.open)return;
    map.closePopup();
    const c=map.getCenter();
    dialog.append(box);
    document.documentElement.classList.add('gn-locked');
    labelFull(true);
    dialog.showModal();
    toggle.focus({preventScroll:true});
    map.scrollWheelZoom.enable();
    resize();map.panTo(c,{animate:false});
  }
  function exit(){
    if(canvas.classList.contains('mapa-gran'))window.mapaGran?.tanca();
    if(!dialog.contains(box))return;
    if(dialog.open)dialog.close();
    home.after(box);
    document.documentElement.classList.remove('gn-locked');
    labelFull(false);map.scrollWheelZoom.disable();
    resize();toggle.focus({preventScroll:true});
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();exit()});
  dialog.addEventListener('close',()=>{if(!dialog.open)exit()});
  new ResizeObserver(()=>{if(canvas.offsetWidth&&dialog.open)resize()}).observe(canvas);
  // Un punt pot ser dins de l'exterior i caure sobre un forat de roca.
  function inside(ring,x,y){
    let inRing=false;
    for(let n=0,m=ring.length-1;n<ring.length;m=n++){
      const [x0,y0]=ring[m],[x1,y1]=ring[n];
      if((y0>y)!==(y1>y)&&x<(x1-x0)*(y-y0)/(y1-y0)+x0)inRing=!inRing;
    }
    return inRing;
  }
  function query(ll){
    map.closePopup();point.clearLayers();
    const card=document.createElement('div');
    card.className='gn-popup';card.setAttribute('role','status');
    el(card,'b','',t('Gel cartografiat','Hielo cartografiado','Mapped ice')+' · '+name(i));
    for(const y of years){
      const inIce=site[y]?.polys.some(poly=>inside(poly[0],ll.lng,ll.lat)&&
        !poly.slice(1).some(ring=>inside(ring,ll.lng,ll.lat)));
      const row=el(card,'div','gn-check');
      el(row,'span','',ctx.source[y]+' · '+y);
      el(row,'b',inIce?'gn-yes':'',!site[y]?unavailable:inIce?t('Sí','Sí','Yes'):t('No','No','No'));
    }
    el(card,'small','',ll.lat.toFixed(5)+'°, '+ll.lng.toFixed(5)+'°');
    const marker=L.circleMarker(ll,{pane:'gnLine',interactive:false,radius:5,color:'#081e39',weight:2,fillOpacity:1,fillColor:'#fff'}).addTo(point);
    const popup=L.popup({fullApp:false,maxWidth:Math.min(260,canvas.clientWidth-64),minWidth:Math.min(208,canvas.clientWidth-62),offset:[0,-4],autoPanPadding:[8,14]})
      .setLatLng(ll).setContent(card);
    popup.on('remove',()=>point.removeLayer(marker));
    popup.openOn(map);
  }
  const main=el(root,'div','gn-analysis');methods.before(main);
  const head=el(main,'div','gn-head');
  const title=el(head,'h3');
  const personal=link(head,t('Pàgina de la glacera','Página del glaciar','Glacier page'),'#');
  icon(personal,'M4 12H20 M14 6 20 12 14 18');
  const cards=el(main,'div','gn-cards');
  const rhythm=el(cards,'div','gn-card gn-rhythm');
  const fragments=el(cards,'div','gn-card gn-fragments');
  function disclosure(cls,label){
    const block=el(main,'details','gn-details '+cls);
    const summary=el(block,'summary');
    el(summary,'span','',label);
    const stat=el(summary,'b');
    return {block,stat,body:el(block,'div','gn-content')};
  }
  const bands=disclosure('gn-bands',t('Pèrdua per altitud','Pérdida por altitud','Loss by elevation'));
  const front=disclosure('gn-front',t('Front de la glacera','Frente del glaciar','Glacier front'));
  const fav=disclosure('gn-favorites',t('Les meves glaceres','Mis glaciares','My glaciers'));
  function rates(){
    rhythm.replaceChildren();
    el(rhythm,'h4','',t('Ritme de canvi','Ritmo de cambio','Rate of change'));
    const rows=el(rhythm,'div','gn-rates');
    for(const [x,y] of [[2000,2011],[2011,2023]]){
      const row=el(rows,'div');
      el(row,'span','',x+'–'+y);
      const rate=site[y]?(site[y].ha-site[x].ha)/(y-x):null;
      el(row,'strong','',rate===null?'—':signed(rate,Math.abs(rate)<.01?3:2));
      el(row,'small','',rate===null?unavailable:perYear);
    }
    const group=sectors.filter(s=>s[a]&&s[b]).map(s=>pct(s,a,b)).sort((x,y)=>x-y);
    const m=group.length/2,median=(group[Math.ceil(m)-1]+group[Math.floor(m)])/2;
    const relative=+(pct(site,a,b)-median).toFixed(1);
    const context=el(rhythm,'div','gn-median');
    el(context,'span','',t('Mediana de ','Mediana de ','Median of ')+group.length+t(' sectors',' sectores',' sectors')+' · '+a+'–'+b);
    el(context,'b','',signed(median,1)+' %');
    const phrase=relative===0?t('La variació coincideix amb la mediana.','La variación coincide con la mediana.','The change matches the median.'):
      (relative<0?t('Pèrdua superior a la mediana en ','Pérdida superior a la mediana en ','Loss exceeds the median by '):
        t('Pèrdua inferior a la mediana en ','Pérdida inferior a la mediana en ','Loss is below the median by '))+
        dec(Math.abs(relative),1)+t(' punts percentuals.',' puntos porcentuales.',' percentage points.');
    el(rhythm,'p','',phrase);
  }
  function drawParts(data){
    fragments.replaceChildren();
    el(fragments,'h4','',t('Fragmentació del gel','Fragmentación del hielo','Ice fragmentation'));
    const figs=el(fragments,'div','gn-figs');
    for(const y of years){
      const parts=data.parts[y];
      const fig=el(figs,'div');
      el(fig,'b','',y);
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox',heights.viewBox);svg.setAttribute('aria-hidden','true');
      fig.append(svg);
      (data.shapes[y]||[]).forEach((d,j)=>{
        const p=document.createElementNS(svg.namespaceURI,'path');
        p.setAttribute('d',d);p.setAttribute('fill-rule','evenodd');
        p.setAttribute('fill',['#71d6ff','#ffbf68','#cbadff'][j%3]);svg.append(p);
      });
      el(fig,'span','',!parts?unavailable:parts.length===1?t('1 peça','1 pieza','1 body'):
        parts.length+t(' peces',' piezas',' bodies'));
    }
    el(fragments,'p','',t('Peces de gel separades de 0,1\u00a0ha o més. Mateixa escala, nord a dalt.',
      'Piezas de hielo separadas de 0,1\u00a0ha o más. Misma escala, norte arriba.',
      'Separate ice bodies of at least 0.1\u00a0ha. Same scale, north up.'));
  }
  function favorites(){
    fav.stat.textContent=stars.size+' / '+sectors.length;
    const body=fav.body;body.replaceChildren();
    el(body,'p','',t('Marca l’estrella al costat del nom per comparar les teves glaceres en aquest dispositiu.',
      'Pulsa la estrella junto al nombre para comparar tus glaciares en este dispositivo.',
      'Use the star beside each name to compare your glaciers on this device.'));
    if(!stars.size)return;
    const list=el(body,'div','gn-list');
    for(const id of stars){
      const s=sectors[id];
      const block=el(list,'div','gn-favcard');
      const h=button(block,name(id),()=>go('canvi',id,{pair:s[b]?k:2}),'gn-jump');
      icon(h,'M4 12H20 M14 6 20 12 14 18');
      for(const [x,y] of [periods[0],periods[2],periods[1]]){
        const row=el(block,'div','gn-favrow'+(x===a&&y===b?' gn-current':''));
        el(row,'span','',x+'–'+y);
        el(row,'b','',s[y]?signed(pct(s,x,y),1)+' %':'—');
      }
      el(block,'small','',s[b]?a+'–'+b+' · '+signed(s[b].ha-s[a].ha)+' ha':t('Sense contorn del 2023','Sin contorno de 2023','No 2023 outline'));
    }
  }
  function drawBands(data){
    const rows=data.pairs[a+'-'+b].filter(r=>r[1]+r[2]+r[3]>0).reverse();
    const body=bands.body;body.replaceChildren();
    const peak=rows.reduce((best,row)=>row[1]>best[1]?row:best);
    const band=row=>row[0]+'–'+(row[0]+heights.step)+' m';
    bands.stat.textContent=peak[1]?t('Màxim','Máximo','Peak')+' · '+ha(peak[1])+' · '+band(peak):'0 ha';
    el(body,'p','',t('Superfície cartografiada el ','Superficie cartografiada en ','Area mapped in ')+a+
      t(' que queda fora del límit del ',' que queda fuera del límite de ',' outside the ')+b+t('.','.',' outline.'));
    const chart=el(body,'div','gn-chart');
    for(const row of rows){
      const line=el(chart,'div',row===peak?'gn-peak':'');
      el(line,'span','',band(row));
      const track=el(line,'div','gn-track');
      el(track,'i').style.width=(peak[1]?row[1]/peak[1]*100:0)+'%';
      el(line,'b','',ha(row[1]));
    }
    const total=col=>rows.reduce((sum,row)=>sum+row[col],0);
    const key=el(body,'div','gn-sum');
    for(const [j,label] of [t('Només el ','Solo en ','Only in ')+a,t('Només el ','Solo en ','Only in ')+b,t('Tots dos anys','Ambos años','Both years')].entries()){
      const cell=el(key,'div');
      el(cell,'span','',label);
      el(cell,'b','',ha(total(j+1)));
    }
    el(body,'p','',t('El gràfic mostra la pèrdua bruta. Per obtenir el canvi net cal tenir en compte també l’àrea exclusiva del segon inventari. Les franges fan servir el mateix relleu de referència per a tots dos anys.',
      'El gráfico muestra la pérdida bruta. Para calcular el cambio neto también hay que considerar el área exclusiva del segundo inventario. Las franjas usan el mismo relieve de referencia en ambos años.',
      'The chart shows gross loss. Net change also accounts for the area mapped only in the second inventory. Both years use the same reference terrain.'));
  }
  let axisButton;
  const axisLabels=[t('Mostra l’eix al mapa','Mostrar el eje en el mapa','Show axis on map'),t('Amaga l’eix','Ocultar el eje','Hide axis')];
  function clear(){
    map.closePopup();point.clearLayers();axis.clearLayers();
    if(axisButton){
      axisButton.textContent=axisLabels[0];axisButton.setAttribute('aria-pressed','false');
    }
  }
  function showAxis(field,f){
    if(axis.getLayers().length){clear();return}
    ctx.stopMeasure();clear();
    const ll=([x,y])=>L.latLng(y,x);
    const ends=[ll(field.a),ll(field.b)],points=[ll(f.from),ll(f.to)];
    const stroke=(line,color,weight,dashArray)=>L.polyline(line,{pane:'gnLine',interactive:false,color,weight,dashArray}).addTo(axis);
    stroke(ends,'#09223f',4);stroke(ends,'#fff',2,'6 5');
    stroke(points,'#051933',8);stroke(points,'#fff',4);
    for(const [j,end] of ends.entries()){
      L.marker(end,{interactive:false,keyboard:false,icon:L.divIcon({className:'gn-end',iconSize:[24,24],html:j?'B':'A'})}).addTo(axis);
      L.circleMarker(points[j],{pane:'gnLine',interactive:false,color:'#08203c',weight:2,fillColor:j?'#80efff':'#ffce46',fillOpacity:1,radius:6})
        .addTo(axis).bindTooltip(String(j?b:a),{className:'gn-tag',permanent:true,direction:j?'left':'right',offset:[j?-8:8,0]});
    }
    axisButton.textContent=axisLabels[1];axisButton.setAttribute('aria-pressed','true');
    canvas.scrollIntoView({block:'center',behavior:'instant'});
    map.fitBounds(ends,{padding:[62,65],maxZoom:17,animate:false});
    canvas.focus({preventScroll:true});
  }
  function drawFront(field){
    const f=field.pairs[k],body=front.body;
    body.replaceChildren();
    const ok=f.status==='retreat';
    const value=fmt(Math.abs(f.m))+' m';
    const label=ok?t('Retrocés estimat a l’eix A–B','Retroceso estimado en el eje A–B','Estimated retreat along A–B'):
      t('Límit cartografiat a l’eix A–B','Límite cartografiado en el eje A–B','Mapped edge along A–B');
    const direction=f.m?t(' cap a ',' hacia ',' towards ')+(f.m>0?'A':'B'):'';
    front.stat.textContent=ok?t('Retrocés estimat','Retroceso estimado','Estimated retreat')+' · '+value:
      t('Límit','Límite','Edge')+' · '+value+direction;
    el(body,'h4','',label+' · '+a+'–'+b);
    const readout=el(body,'div','gn-distance');
    el(readout,'strong','',value);
    el(readout,'span','',f.m?direction:t('Límits coincidents en aquest punt','Límites coincidentes en este punto','Outlines coincide here'));
    if(i===1||i===7)el(body,'p','',t('La mesura correspon al cos inferior.','La medida corresponde al cuerpo inferior.','The measurement covers the lower ice body.'));
    if(!ok)el(body,'p','gn-warn',t('Aquest tall no permet deduir si el front ha avançat, ha retrocedit o s’ha mantingut.',
      'Este corte no permite deducir si el frente ha avanzado, retrocedido o se ha mantenido.',
      'This section alone cannot establish advance, retreat or stability.'));
    el(body,'p','',t('Distància horitzontal entre les dues últimes interseccions amb el gel en direcció a B. És una estimació cartogràfica sense validació de camp.',
      'Distancia horizontal entre las dos últimas intersecciones con el hielo en dirección a B. Es una estimación cartográfica sin validación de campo.',
      'Horizontal distance between the last ice boundary for each year towards B. This map estimate has no field validation.'));
    if(f.spread){
      el(body,'p','',t('En desplaçar l’eix 10\u00a0m a banda i banda, el canvi cap a A varia entre ',
        'Al desplazar el eje 10\u00a0m a cada lado, el cambio hacia A varía entre ',
        'Moving the axis 10\u00a0m to either side gives a range towards A of ')+
        f.spread.map(v=>fmt(v).replace('-','−')+' m').join(t(' i ',' y ',' to '))+
        t('. Els valors negatius indiquen un canvi cap a B. El rang mostra la sensibilitat al traçat.',
          '. Los valores negativos indican un cambio hacia B. El rango refleja la sensibilidad al trazado.',
          '. Negative values indicate a shift towards B. The range reflects sensitivity to the axis.'));
    }
    const actions=el(body,'div','gn-actions');
    axisButton=button(actions,axisLabels[0],()=>showAxis(field,f));
    axisButton.setAttribute('aria-pressed','false');
    button(actions,t('Perfil del terreny','Perfil del terreno','Terrain profile'),()=>go('seccio',i,{vista:'perfil'}));
  }
  el(methods,'p','',t('El ritme és el canvi de superfície publicat dividit pels anys entre inventaris. No hi ha observacions anuals. La mediana dona el mateix pes a cada sector amb dades dels dos anys. La consulta puntual només indica si el punt cau dins del contorn d’aquest sector.',
    'El ritmo es el cambio de superficie publicada dividido por los años entre inventarios. No hay observaciones anuales. La mediana da el mismo peso a cada sector con datos de ambos años. La consulta puntual solo indica si el punto está dentro del contorno del sector.',
    'Rates divide the change in published area by the years between inventories. There are no yearly observations. The median weights each sector with both years equally. A point query tests membership in the selected sector only.'));
  el(methods,'p','',t('El mapa per etapes identifica l’últim inventari en què encara hi havia gel cartografiat de manera continuada des del 2000. El lila agrupa la resta de combinacions. La fragmentació compta peces desconnectades i pot variar amb la precisió del traçat. Cada peça no és necessàriament una glacera independent.',
    'El mapa por etapas identifica el último inventario en que el hielo seguía cartografiado de forma continua desde 2000. El lila agrupa las demás combinaciones. La fragmentación cuenta piezas separadas y puede variar con la precisión del trazado. Cada pieza no es necesariamente un glaciar independiente.',
    'The staged map marks the last inventory in an uninterrupted sequence starting in 2000. Purple groups other combinations. Fragment counts depend on mapping detail. Separate pieces do not necessarily represent independent glaciers.'));
  el(methods,'p','',t('Càlculs de La neu en xifres. Les superfícies per franja es calculen en projecció equivalent a partir dels contorns i d’una malla de relleu d’uns 7\u00a0m. Poden diferir de les xifres publicades. Per estimar el retrocés es revisa l’orientació del tall, el pendent, la continuïtat del gel i la coherència de tres eixos paral·lels.',
    'Cálculos de La neu en xifres. Las áreas por franja se calculan en proyección equivalente a partir de los contornos y una malla de relieve de unos 7\u00a0m. Pueden diferir de las cifras publicadas. Para estimar el retroceso se revisan la orientación, la pendiente, la continuidad del hielo y la coherencia de tres ejes paralelos.',
    'Calculations by La neu en xifres. Elevation bands use equal-area projection and a terrain grid of about 7\u00a0m. Polygon areas can differ from published figures. Retreat estimates depend on orientation, slope, continuity of mapped ice and consistency across three parallel lines.'));
  const links=el(methods,'div','gx-links g-fonts');
  link(links,'MDT05 · IGN España / scne.es','https://centrodedescargas.cnig.es/CentroDescargas/');
  link(links,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
  link(links,'RGE ALTI® · IGN France','https://geoservices.ign.fr/rgealti');
  link(links,'Licence Ouverte 2.0','https://www.etalab.gouv.fr/licence-ouverte-open-licence/');
  link(links,t('Càlcul per franges','Cálculo por franjas','Elevation calculations'),'https://github.com/Martiroca99/nivomarti/blob/main/scripts/gel_cotes.py');
  link(links,t('Criteris del front','Criterios del frente','Front criteria'),'https://github.com/Martiroca99/nivomarti/blob/main/scripts/gel_fronts.py');
  // Un sol parell de peticions per sessió, sense bloquejar el mapa ni les mesures.
  function render(iNew,pair,staged){
    i=iNew;k=pair;[a,b]=periods[k];site=sectors[i];
    clear();stageLabel(staged);
    title.textContent=name(i)+' · '+a+'–'+b;
    personal.href=new URL(path(i),location.href).href;
    badge.replaceChildren();
    el(badge,'b','',name(i));
    el(badge,'span','',a+'–'+b+'　'+signed(pct(site,a,b),1)+' %');
    rates();favorites();
    if(heights)drawElevation();
    if(fields)drawFront(fields[i]);
  }
  function drawElevation(){
    const data=heights.sites[i];
    drawParts(data);drawBands(data);
  }
  async function load(key,part){
    const isBand=key==='cotes';
    const parent=isBand?fragments:part.body;
    parent.textContent=t('Carregant…','Cargando…','Loading…');
    part.stat.textContent='…';
    try{
      const response=await fetch('dades/gel-analisi/'+key+'.json');
      if(!response.ok)throw Error(response.status);
      const data=await response.json();
      const items=isBand?data.sites:data;
      if(items.length!==sites.length||items.some((s,j)=>s.name!==(isBand&&j===3?'Maladeta oriental':sites[j][0])))throw Error(key);
      part.body.replaceChildren();
      if(isBand){heights=data;drawElevation()}else{fields=data;drawFront(fields[i])}
    }catch(error){
      if(isBand)heights=null;else fields=null;
      part.stat.textContent=unavailable;
      part.body.replaceChildren();
      if(isBand)fragments.textContent=unavailable;
      button(part.body,t('Torna-ho a provar','Volver a intentar','Try again'),()=>load(key,part));
    }
  }
  load('cotes',bands);load('fronts',front);
  return {render,query,exit,clear,favorites};
};
