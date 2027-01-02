/* La Maladeta i Alba. Límits de Chueca Cía i Julián Andrés (2004), fronts de
   Marta et al. (2021), Figshare v5. Els fronts es mantenen com a línies obertes. */
window.gelSud=function(ctx){
  'use strict';
  const {root,t}=ctx;
  const fmt=n=>n.toLocaleString(t('ca','es','en'),{maximumFractionDigits:1});
  const files=['maladeta-alba-contorns-orientatius','maladeta-fronts-1820-2011']
    .map(name=>'dades/gel-historia/'+name+'.geojson');
  const source='https://doi.org/10.18172/cig.1135';
  const fronts='https://doi.org/10.6084/m9.figshare.13700215.v5';
  const license='https://creativecommons.org/licenses/by/4.0/';
  const aragon='https://www.boa.aragon.es/cgi-bin/EBOA/BRSCGI?CMD=VEROBJ&MLKOB=1130310763737&type=pdf#page=6';
  const pnoa='https://pnoa.ign.es/pnoa-imagen/visualizadores-y-servicios-web';
  const context='img/glaceres/historia/maladeta-pnoa-context.jpg';
  const peaks=[['Alba',42.65593201,.62069397],['Cordier',42.64918537,.63342395],['Maladeta',42.64641667,.64038889]];
  const dates=['1820-1830','1857','1876','1901-1904','1934-1935','1957','1981','1990','2000','2011'];
  const date=d=>d.replace('-','–');
  const add=(parent,tag,cls,label)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(label!=null)node.textContent=label;
    parent.append(node);return node;
  };
  function button(parent,title,fn){
    const b=add(parent,'button','gx-btn',title);
    b.type='button'; b.onclick=fn; return b;
  }
  function link(parent,title,url,download=false){
    const a=add(parent,'a','',title);
    a.href=url;
    if(download)a.download=url.split('/').pop();
    else { a.rel='noopener'; a.target='_blank'; }
  }
  let mask=3, period=10, map, fitted, layers, frontLayer, pending, camera, quiet=false;
  let photo=true, syncPhoto;
  const main=add(root,'div','gsud');
  const heading=add(main,'div','gx-subhead');
  const title=t('La Maladeta i Alba','La Maladeta y Alba','Maladeta and Alba');
  add(heading,'h3','',title);
  const tools=add(heading,'div','gsud-tools');
  const aerial=button(tools,t('Ortofoto','Ortofoto','Aerial photo'),()=>{
    photo=!photo;sync();ctx.changed();
  });
  const recenter=button(tools,t('Centra','Centrar','Recenter'),()=>{camera=null;resume();ctx.changed()});
  const grid=add(main,'div','gsud-grid');
  const atlas=add(grid,'div','gsud-atlas');
  const box=add(atlas,'div','gsud-map');
  box.setAttribute('role','region');
  box.setAttribute('aria-label',title+' · '+t('Contorns i fronts del gel','Contornos y frentes del hielo','Ice outlines and glacier fronts'));
  const north=add(atlas,'div','gsud-north','N');
  north.setAttribute('aria-hidden','true');
  const warning=add(atlas,'div','gsud-warning');
  warning.setAttribute('role','status');
  warning.hidden=true;
  const status=add(atlas,'div','gsud-status');
  status.setAttribute('role','status');
  const picks=add(atlas,'div','gsud-picks');
  picks.setAttribute('role','group');
  picks.setAttribute('aria-label',t('Mostra o amaga els contorns','Muestra u oculta los contornos','Show or hide outlines'));
  const buttons=dates.slice(0,2).map((d,i)=>{
    const b=button(picks,'',()=>{
      mask^=1<<i;
      if(!mask&&!period)period=10;
      sync();ctx.changed();
    });
    add(b,'strong','',date(d));
    add(b,'span');
    return b;
  });
  const side=add(grid,'div','gsud-side');
  const label=add(side,'label','gsud-label');
  add(label,'strong','',t('Posició del front glacial','Posición del frente glaciar','Glacier front position'));
  const select=add(label,'select');
  select.add(new Option(t('Amaga el front','Ocultar el frente','Hide front'),'0'));
  dates.forEach((d,i)=>select.add(new Option(date(d),String(i+1))));
  const count=add(side,'div','gsud-count');
  count.setAttribute('aria-live','polite');count.hidden=true;
  select.onchange=()=>{
    period=+select.value;
    if(!period&&!mask)mask=3;
    sync();ctx.changed();
  };
  add(side,'p','',t(
    'Toca les dates sota el mapa per comparar els dos límits aproximats. La superfície publicada per al màxim de 1820–1830 inclou el gel del circ d’Alba.',
    'Toca las fechas bajo el mapa para comparar los dos límites aproximados. La superficie publicada para el máximo de 1820–1830 incluye el hielo del circo de Alba.',
    'Tap the dates below the map to compare the two approximate outlines. The published area for the 1820–1830 maximum includes ice in the Alba cirque.'));
  add(side,'p','gsud-hint',t(
    'Els fronts són trams oberts. La posició pot variar desenes de metres entre fonts. Evita mesurar reculades locals en aquest mapa.',
    'Los frentes son tramos abiertos. La posición puede variar decenas de metros entre fuentes. Evita medir retrocesos locales en este mapa.',
    'The fronts are open lines. Positions can differ by tens of metres between sources. Avoid measuring local retreat on this map.'));
  button(side,t('Les nou etapes de la Maladeta','Las nueve etapas de la Maladeta','Nine stages of Maladeta'),()=>ctx.openMaladeta());
  const downloads=add(side,'div','gsud-files');
  link(downloads,t('2 contorns','2 contornos','2 outlines')+' · GeoJSON',files[0],true);
  link(downloads,t('25 trams','25 tramos','25 segments')+' · GeoJSON',files[1],true);
  const by=add(main,'p','gsud-refs');
  by.append(t('Ortofoto del 2024 i detall més recent disponible, posteriors als límits històrics','Ortofoto de 2024 y detalle más reciente disponible, posteriores a los límites históricos','2024 imagery and latest available detail, both more recent than the historical outlines')+' · ');
  link(by,'PNOA 2024 / PNOA-MA · IGN España / SCNE',pnoa);
  by.append(' · ');link(by,'CC BY 4.0 · scne.es','https://www.scne.es/');
  by.append(document.createElement('br'));
  by.append(t('Contorns i superfícies','Contornos y superficies','Outlines and areas')+' · ');
  link(by,'Chueca Cía & Julián Andrés (2004)',source);
  by.append(' · ');
  link(by,t('Fig. 3 i taula 1','Fig. 3 y tabla 1','Fig. 3 and table 1'),'https://publicaciones.unirioja.es/ojs/index.php/cig/en/article/download/1135/1055#page=8');
  by.append(' · ');link(by,'CC BY 4.0',license);
  by.append(document.createElement('br'), t('Fronts','Frentes','Fronts')+' · ');
  link(by,'Marta et al. (2021) · Figshare v5',fronts);
  by.append(' · ');link(by,'CC BY 4.0',license);
  by.append(' · ');link(by,t('Cims · Govern d’Aragó','Cumbres · Gobierno de Aragón','Peaks · Government of Aragon'),aragon);
  by.append(' · ');link(by,t('Punts de control','Puntos de control','Control points')+' · CSV','dades/gel-historia/punts-control.csv',true);
  const details=add(main,'details','gx-method');
  add(details,'summary','',t('Fonts i precisió de la reconstrucció','Fuentes y precisión de la reconstrucción','Sources and reconstruction accuracy'));
  add(details,'p','',t(
    'La neu en xifres ha adaptat la figura 3 de Cuadernos de Investigación Geográfica, 30 (2004), i ha ajustat els dos dibuixos als cims d’Alba, Cordier i Maladeta. El residu quadràtic mitjà als tres punts és de 41 m. Aquest valor descriu l’ajust, però no quantifica la incertesa del límit històric. Les hectàrees provenen de la taula 1.',
    'La neu en xifres ha adaptado la figura 3 de Cuadernos de Investigación Geográfica, 30 (2004), y ha ajustado ambos dibujos a las cumbres de Alba, Cordier y Maladeta. El residuo cuadrático medio en los tres puntos es de 41 m. Este valor describe el ajuste, pero no cuantifica la incertidumbre del límite histórico. Las hectáreas proceden de la tabla 1.',
    'La neu en xifres adapted figure 3 of Cuadernos de Investigación Geográfica, 30 (2004), aligning the two drawings with the peaks of Alba, Cordier and Maladeta. The 41 m root mean square residual describes the fit at those three points. The uncertainty of the historical edge itself remains unknown. Areas come from table 1.'));
  add(details,'p','',t(
    'Els dibuixos georeferenciats ocupen 157,96 ha el 1820–1830 i 152,43 ha el 1857. L’estudi publica 152,3 ha i 148,5 ha, respectivament. Hem mantingut la forma dels dibuixos sense forçar les superfícies.',
    'Los dibujos georreferenciados ocupan 157,96 ha en 1820–1830 y 152,43 ha en 1857. El estudio publica 152,3 ha y 148,5 ha, respectivamente. Hemos mantenido la forma de los dibujos sin forzar las superficies.',
    'The georeferenced drawings cover 157.96 ha in 1820–1830 and 152.43 ha in 1857. The published figures are 152.3 ha and 148.5 ha respectively. We retained the shapes of the drawings without rescaling them to match the published areas.'));
  const note=add(details,'p');
  note.append(t(
    'La neu en xifres ha seleccionat els 25 trams de la Maladeta i els ha convertit a GeoJSON sense desplaçar-los. Fonts de les deu etapes segons ',
    'La neu en xifres ha seleccionado los 25 tramos de la Maladeta y los ha convertido a GeoJSON sin desplazarlos. Fuentes de las diez etapas según ',
    'La neu en xifres selected the 25 Maladeta segments and converted them to GeoJSON without shifting them. Sources for the ten dates according to '));
  link(note,'Marta et al. (2021)','https://doi.org/10.3390/data6100107');
  note.append(' · ');link(note,'1820–2000 · Chueca Cía et al. (2005)','https://doi.org/10.1016/j.geomorph.2004.11.012');
  note.append(' · ');link(note,'2011 · GLIMS','https://www.glims.org/glacierdata/index.php');
  function background(){
    // Impedeix que els filtres del mapa de carrers alterin l’ortofoto.
    const pane='gsudAerial';
    const photoPane=map.createPane(pane);
    photoPane.style.zIndex='220';
    photoPane.style.pointerEvents='none';
    // PNOA 2024 · IGN España / SCNE · WMS pnoa-historico, 1800 × 1280.
    const bounds=L.latLngBounds([42.631,.598],[42.673,.678]);
    const credit=window.credit?.('pnoa')||'<a href="https://www.scne.es/">PNOA · CC BY 4.0 scne.es</a>';
    const local=L.imageOverlay(context,bounds,{pane,zIndex:1,interactive:false,attribution:credit});
    const detail=L.tileLayer('https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{-y}.jpeg',{
      pane,zIndex:2,maxNativeZoom:18,maxZoom:20,noWrap:true,updateWhenIdle:true,
      updateWhenZooming:false,keepBuffer:2,attribution:credit
    });
    window.senseRatlles?.(detail);
    let failed=false;
    function describe(){
      const missing=photo&&map.hasLayer(detail)&&photoPane.querySelector('.gsud-missing');
      warning.hidden=!missing;
      if(missing)warning.textContent=!failed&&bounds.contains(map.getBounds())?
        t('Ortofoto de conjunt','Ortofoto general','Overview photo'):
        t('Ortofoto parcial','Ortofoto parcial','Partial imagery');
    }
    // Conservar la imatge local fins i tot sota el detall durant el zoom i si falla el TMS.
    function syncBase(){
      if(!photo){
        detail.remove();local.remove();warning.hidden=true;
        return;
      }
      local.addTo(map);
      if(!map.getZoom()||!box.clientWidth)return;
      const image=local.getElement();
      const width=map.project(bounds.getNorthEast()).x-map.project(bounds.getSouthWest()).x;
      const needsTiles=failed||!bounds.contains(map.getBounds())||
        (image.naturalWidth&&width*Math.min(2,window.devicePixelRatio||1)>image.naturalWidth);
      if(needsTiles)detail.addTo(map);
      else detail.remove();
      describe();
    }
    local.on('load',()=>{failed=false;syncBase()});
    local.on('error',()=>{failed=true;syncBase()});
    detail.on('tileerror',e=>{e.tile.classList.add('gsud-missing');describe()});
    detail.on('load',describe);
    map.on('moveend',syncBase);
    map.on('unload',()=>{local.off();detail.off()});
    return syncBase;
  }
  function sync(){
    select.value=String(period);
    [aerial,recenter,select,...buttons].forEach(b=>b.disabled=!layers);
    aerial.setAttribute('aria-pressed',String(photo));
    if(layers)syncPhoto();
    buttons.forEach((b,i)=>{
      const show=!!(mask&(1<<i));
      b.setAttribute('aria-pressed',String(show));
      if(!layers)return;
      const shape=layers[i];
      if(show)shape.addTo(map);
      else shape.remove();
    });
    if(!layers)return;
    // Els marges gairebé coincideixen. Mantén els punts blaus damunt dels traços grocs.
    box.classList.toggle('gsud-both',mask===3);
    if(mask===3)layers[1].bringToFront();
    const selected=frontLayer.filter(f=>f.feature.properties.dating===dates[period-1]);
    frontLayer.forEach(f=>{if(selected.includes(f))f.addTo(map).bringToFront();else f.remove()});
    const n=selected.length;
    count.hidden=!period;
    count.textContent=n===1?t('1 tram cartografiat','1 tramo cartografiado','1 mapped segment'):
      n+t(' trams cartografiats',' tramos cartografiados',' mapped segments');
  }
  function resume(){
    if(!layers||!box.clientWidth)return;
    quiet=true;
    map.invalidateSize({pan:false});
    if(camera)map.setView(camera.slice(0,2),camera[2],{animate:false});
    else map.fitBounds(fitted,{animate:false,paddingTopLeft:[61,24],paddingBottomRight:[18,54],maxZoom:17});
    quiet=false;
  }
  async function load(){
    if(pending||layers)return;
    pending=true;
    status.replaceChildren(t('Carregant el mapa…','Cargando el mapa…','Loading map…'));
    try{
      const data=await Promise.all(files.map(async url=>{
        const r=await fetch(url);
        if(!r.ok)throw Error('HTTP '+r.status);
        return (await r.json()).features;
      }));
      const contours=dates.slice(0,2).map(d=>data[0].find(f=>f.properties.periode===date(d)));
      if(!window.L||contours.some(f=>!f||f.geometry.type!=='Polygon')||data[1].length!==25||
        data[1].some(f=>f.geometry.type!=='LineString'||!dates.includes(f.properties.dating)))throw Error('Incomplete map');
      map=L.map(box,{scrollWheelZoom:false,zoomSnap:.25,minZoom:11,maxZoom:20,zoomControl:false,
        maxBounds:[[42.606,.57],[42.69,.7]],maxBoundsViscosity:1});
      window.mapaDosDits?.(map);
      L.control.zoom({zoomInTitle:t('Apropa','Acercar','Zoom in'),zoomOutTitle:t('Allunya','Alejar','Zoom out')}).addTo(map);
      L.control.scale({imperial:false,maxWidth:78}).addTo(map);
      syncPhoto=background();
      fitted=L.latLngBounds([]);
      for(const [name,lat,lng] of peaks){
        fitted.extend([lat,lng]);
        const marker=L.divIcon({className:'gsud-peak',html:'<span>'+name+'</span>',iconSize:[12,12]});
        L.marker([lat,lng],{icon:marker,interactive:false,keyboard:false}).addTo(map);
      }
      layers=contours.map((f,i)=>{
        const shape=L.geoJSON(f,{interactive:false,style:{className:'gsud-line gsud-outline-'+i,color:i?'#85eeff':'#ffd072',weight:2.8,dashArray:i?'2 7':'9 6',fillOpacity:i ? .17 : .09}});
        fitted.extend(shape.getBounds());
        buttons[i].lastChild.textContent=fmt(f.properties.ha_estudi)+' ha';
        return shape;
      });
      frontLayer=L.geoJSON(data[1],{interactive:false,style:{className:'gsud-line',color:'#ff91c4',weight:3.8}}).getLayers();
      frontLayer.forEach(f=>fitted.extend(f.getBounds()));
      map.on('moveend',()=>{
        if(quiet||!box.clientWidth)return;
        const c=map.getCenter();
        camera=[+c.lat.toFixed(6),+c.lng.toFixed(6),map.getZoom()];
        ctx.changed();
      });
      status.hidden=true;
      resume();sync();
    }catch(error){
      if(map)map.remove();
      map=null;layers=null;status.hidden=false;
      count.hidden=true;
      status.replaceChildren(t('No s’ha pogut obrir el mapa.','No se ha podido abrir el mapa.','The map could not be loaded.'));
      button(status,t('Torna-ho a provar','Volver a intentar','Try again'),load);
      sync();
    }finally{pending=false}
  }
  const update=()=>{};
  update.state=()=>({sc:mask,sf:period,...(!photo?{sb:0}:{}),...(camera?{sv:camera.join(',')}: {})});
  update.restore=p=>{
    photo=p.get('sb')!=='0';
    mask=/^[0-3]$/.test(p.get('sc'))?+p.get('sc'):3;
    period=/^([0-9]|10)$/.test(p.get('sf'))?+p.get('sf'):10;
    if(!mask&&!period)mask=3;
    const v=(p.get('sv')||'').split(',').map(Number);
    camera=v.length===3&&v[0]>=42.606&&v[0]<=42.69&&v[1]>=.57&&v[1]<=.7&&v[2]>=11&&v[2]<=20?v:null;
    resume();sync();
  };
  update.pause=()=>map?.stop();
  update.resume=resume;
  if(window.ResizeObserver)new ResizeObserver(resume).observe(box);
  sync();load();
  return update;
};
