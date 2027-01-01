// La pàgina de glaceres té la seva pròpia escena. Només s'inicia en demanar-la.
(() => {
  'use strict';
  const base = document.baseURI;
  const local = file => new URL(file,base).href;
  const terrain = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
  const pnoa = 'https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{south}.jpeg';
  const ign = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&FORMAT=image/jpeg&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM';
  const url = (pattern,z,x,y) => pattern.replace('{z}',z).replace('{x}',x).replace('{y}',y).replace('{south}',2**z-1-y);
  const read = async (path,signal) => {
    const r = await fetch(path,{signal});
    if(!r.ok) throw Error('HTTP '+r.status);
    return r;
  };
  const json = async file => (await read(local(file))).json();
  const aborted = () => new DOMException('Aborted','AbortError');
  let css, sequence = 0;
  function style(){
    if(css) return css;
    const link = document.createElement('link');
    link.rel='stylesheet';
    link.href=local('vendor/maplibre/maplibre-gl.css?v=6.22.0');
    css=new Promise((ok,fail)=>{
      link.onload=ok;
      link.onerror=()=>{ link.remove(); css=null; fail(Error('CSS')); };
      document.head.append(link);
    });
    return css;
  }

  // El treballador dedicat llegeix els MDT del web i lliura altituds Terrarium.
  // El servei extern de reserva únicament s'utilitza si no es pot llegir el relleu.
  function heights(){
    const pending = new Map();
    let worker, n=0;
    function stop(){
      if(worker) worker.terminate();
      worker=null;
      for(const entry of pending.values()) entry.fail(Error('DEM'));
      pending.clear();
    }
    if(window.Worker && window.OffscreenCanvas && window.createImageBitmap){
      try{
        worker=new Worker(local('neu3d-tesseles.js?v=35'));
        worker.onerror=stop;
        worker.onmessage=({data})=>{
          const item=pending.get(data.id);
          if(!item){ data.bm?.close(); return; }
          if(!data.bm || data.faltaRelleu){ data.bm?.close(); item.fail(Error('DEM')); }
          else item.ok({data:data.bm});
        };
        worker.postMessage({tipus:'config',base,dem:terrain,idxRel:null,cau:80});
      }catch{stop();}
    }
    return {
      stop,
      async tile(z,x,y,signal){
        if(worker){
          try{
            return await new Promise((ok,fail)=>{
              const id=++n;
              const cancel=()=>finish(fail,aborted());
              const timer=setTimeout(()=>finish(fail,Error('DEM timeout')),18000);
              function finish(fn,value){
                clearTimeout(timer);
                pending.delete(id);
                signal.removeEventListener('abort',cancel);
                fn(value);
              }
              pending.set(id,{ok:data=>finish(ok,data),fail:err=>finish(fail,err)});
              signal.addEventListener('abort',cancel,{once:true});
              worker.postMessage({tipus:'tessel·la',id,url:'dem://'+[z,x,y].join('/')});
            });
          }catch(e){if(signal.aborted) throw aborted();}
        }
        const res=await read(url(terrain,z,x,y),signal);
        return {data:await res.arrayBuffer()};
      }
    };
  }

  // Es retallen els dos vols a la frontera. El blanc de la neu no és transparència.
  function imagery(onMissing){
    const files=json('img/fons-regions/llista.json').then(data=>{
      const list=new Set();
      for(const [z,keys] of Object.entries(data.regions)) for(const key of keys) list.add(z+'/'+key);
      return list;
    }).catch(()=>null);
    const regions=(window.regionsMapa ? window.regionsMapa(json) : json('dades/regions.geojson')).catch(()=>null);
    let atZoom=-1, shapes;
    const blank=()=>createImageBitmap(new ImageData(1,1));
    return async function(kind,z,x,y,signal){
      if(kind==='mosaic'){
        const key=[z,x,y].join('/');
        const list=await files;
        if(list && !list.has(key)) return {data:await blank()};
        const r=await read(local('img/fons-regions/regions/'+key+'.webp'),signal);
        return {data:await r.arrayBuffer()};
      }
      const data=await regions;
      if(signal.aborted) throw aborted();
      if(!data || !window.L){ onMissing(); return {data:await blank()}; }
      if(z!==atZoom){
        const paths={'arago/':pnoa,'luchon-navarra/':ign,'catalunya-nord-arieja/':ign};
        shapes=data.features.filter(f=>paths[f.properties.href]).flatMap(f=>
          f.geometry.coordinates.map(([ring])=>({
            src:paths[f.properties.href],
            points:ring.map(([lon,lat])=>L.CRS.EPSG3857.latLngToPoint(L.latLng(lat,lon),z))
          })));
        atZoom=z;
      }
      const origin=L.point(256*x,256*y), box=L.bounds(origin,origin.add([256,256]));
      const clips=new Map();
      for(const shape of shapes){
        const poly=L.PolyUtil.clipPolygon(shape.points,box);
        if(poly.length<3) continue;
        const path=clips.get(shape.src)||new Path2D();
        poly.forEach((v,i)=>path[i?'lineTo':'moveTo'](v.x-origin.x,v.y-origin.y));
        path.closePath();
        clips.set(shape.src,path);
      }
      if(!clips.size) return {data:await blank()};
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d');
      await Promise.all([...clips].map(async ([src,path])=>{
        try{
          const r=await read(url(src,z,x,y),signal);
          const bm=await createImageBitmap(await r.blob());
          ctx.save(); ctx.clip(path); ctx.drawImage(bm,0,0,256,256); ctx.restore(); bm.close();
        }catch(e){ if(signal.aborted) throw aborted(); onMissing(); }
      }));
      return {data:await createImageBitmap(canvas)};
    };
  }

  window.gelRelleu = ({root,sites,cryo,glaciers,rgi,first,groups=first,second,t,index=0}) => {
    let current=index, map, release, epoch=0, fallback=false, loaded=false;
    const add=(parent,tag,cls,label)=>{
      const el=document.createElement(tag); el.className=cls;
      if(label) el.textContent=label;
      parent.append(el);
      return el;
    };
    const btn=(parent,label,action)=>{
      const b=add(parent,'button','gr-btn',label); b.type='button'; b.onclick=action; return b;
    };
    const frame=add(root,'div','gr-frame');
    const header=add(frame,'div','gr-head');
    const title=add(header,'h3','gr-title');
    const open=t('Explora en 3D','Explora en 3D','Explore in 3D');
    const toggle=btn(header,open,()=>scene.hidden?start():close());
    toggle.classList.add('gr-launch');
    toggle.setAttribute('aria-expanded','false');
    const scene=add(frame,'div','gr-scene');
    scene.hidden=true;
    const wrap=add(scene,'div','gr-wrap');
    const container=add(wrap,'div','gr-map');
    const controls=add(wrap,'div','gr-tools');
    const goHome=btn(controls,t('Centra','Centrar','Recenter'),()=>reset());
    const tilt=btn(controls,t('Des de dalt','Desde arriba','Top view'),()=>{
      if(map) map.easeTo({pitch:map.getPitch()<10?53:0,duration:duration()});
    });
    const row=add(scene,'div','gr-years');
    const status=add(scene,'div','gr-status');status.setAttribute('role','status');
    add(scene,'div','gr-help',t(
      'Gira i inclina la vista amb dos dits o amb el botó dret del ratolí. Els anys indiquen els perímetres. La imatge i el relleu de fons són els mateixos per a tots els anys.',
      'Gira e inclina la vista con dos dedos o con el botón derecho del ratón. Los años indican los perímetros. La imagen y el relieve son los mismos para todos los años.',
      'Rotate and tilt with two fingers or the right mouse button. Dates refer to outlines. The imagery and terrain stay the same for all years.'));
    const years=[
      {year:2000,source:'GLIMS',color:'#ffcf54',dash:[4,1],shape:i=>(groups[i]||[]).map(k=>glaciers[k][2])},
      {year:2011,source:'RGI',color:'#61ede9',dash:[1,1],shape:i=>(second[i]||[]).map(k=>rgi[k][2])},
      {year:2023,source:'CryoPyr',color:'#ff73bc',shape:i=>cryo[i]?.[4]||[]}
    ];
    const duration=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?0:450;
    function toggleYear(y){
      const on=y.button.getAttribute('aria-pressed')!=='true';
      y.button.setAttribute('aria-pressed',String(on));
      if(loaded && map?.getLayer('edge'+y.year)){
        for(const id of ['line','edge']) map.setLayoutProperty(id+y.year,'visibility',on?'visible':'none');
      }
    }
    for(const y of years){
      y.button=btn(row,'',()=>toggleYear(y));
      y.button.style.setProperty('--gr-hue',y.color);
      add(y.button,'b','',String(y.year));
      add(y.button,'small','',y.source);
      y.button.setAttribute('aria-pressed',String(y.year!==2011));
    }
    function geometry(y){
      const coordinates=y.shape(current);
      return {type:'FeatureCollection',features:coordinates.length?[
        {type:'Feature',properties:{year:y.year},geometry:{type:'MultiPolygon',coordinates}}
      ]:[]};
    }
    function camera(){
      const points=years.flatMap(y=>y.shape(current).flat(2));
      const s=sites[current], lat=s[4], lon=s[5];
      let west=Infinity,south=Infinity,east=-Infinity,north=-Infinity;
      for(const [x,y] of points){
        west=Math.min(west,x);east=Math.max(east,x);south=Math.min(south,y);north=Math.max(north,y);
      }
      const center=points.length?[(west+east)/2,(south+north)/2]:[lon,lat];
      const compass=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
      const bearing=(Math.max(0,compass.indexOf(s[3]))*22.5+180)%360;
      const span=Math.max(0.006,Math.hypot(east-west,(north-south)/Math.cos(lat*Math.PI/180)));
      const pixels=Math.max(200,Math.min(container.clientWidth,container.clientHeight));
      const zoom=Math.min(15,Math.max(11,Math.log2(360*pixels*.66/(512*span))));
      return {center,bearing,pitch:53,zoom};
    }
    function reset(){if(loaded && map) map.jumpTo(camera());}
    function update(i){
      if(!sites[i]) return;
      current=i;
      const name=i===3?t('Maladeta oriental','Maladeta oriental','Eastern Maladeta'):sites[i][0];
      title.textContent=t('Relleu en 3D','Relieve en 3D','3D terrain')+' · '+name;
      container.setAttribute('aria-label',title.textContent);
      for(const y of years){
        y.button.disabled=!y.shape(i).length;
        if(y.button.disabled) y.button.title=t('Sense perímetre disponible','Sin perímetro disponible','No available outline');
        else y.button.removeAttribute('title');
        if(loaded && map?.getSource('ice'+y.year)) map.getSource('ice'+y.year).setData(geometry(y));
      }
      if(!years.some(y=>!y.button.disabled && y.button.getAttribute('aria-pressed')==='true')){
        const latest=years.slice().reverse().find(y=>!y.button.disabled); if(latest) toggleYear(latest);
      }
      reset();
    }
    function mapStyle(scheme){
      const credit=(window.credit ? window.credit('icgc-orto s2 bdortho osm') : 'ICGC · PNOA · Copernicus · IGN France · OSM')+
        ' · GLIMS / RGI · <a href="https://doi.org/10.5281/zenodo.24463239">CryoPyr</a>';
      const demCredit=window.credit ? window.credit('icgc mdt05 rgealti dem terrain') : 'ICGC · IGN ES · IGN FR · Copernicus DEM · Terrain Tiles';
      const tile=(type,kind,lo,hi,extra={})=>({type,tiles:[scheme+'://'+kind+'/{z}/{x}/{y}'],minzoom:lo,maxzoom:hi,tileSize:256,...extra});
      const sources={
        elev:tile('raster-dem','height',5,14,{encoding:'terrarium',attribution:demCredit}),
        preview:{type:'image',url:local('img/fons-regions/pirineu.webp'),coordinates:[[-1.40625,43.32517767999294],[3.515625,43.32517767999294],[3.515625,42.03297433244139],[-1.40625,42.03297433244139]]},
        mosaic:tile('raster','mosaic',8,12,{attribution:credit}),
        ortho:tile('raster','detail',13,17)
      };
      const layers=[
        {id:'sky',type:'background',paint:{'background-color':'#adcfe1'}},
        ...['preview','mosaic','ortho'].map(id=>({id,source:id,type:'raster',paint:{'raster-fade-duration':180,'raster-saturation':-.07}}))
      ];
      for(const y of years){
        const source='ice'+y.year;
        sources[source]={type:'geojson',data:geometry(y),tolerance:0.1,maxzoom:17};
        const layout={'line-join':'round',visibility:y.button.getAttribute('aria-pressed')==='true'?'visible':'none'};
        layers.push({id:'edge'+y.year,source,type:'line',layout,paint:{'line-color':'#071e32','line-width':5,'line-opacity':.8}},
          {id:'line'+y.year,source,type:'line',layout,paint:{'line-color':y.color,'line-width':3,...(y.dash?{'line-dasharray':y.dash}:{})}});
      }
      return {version:8,sources,layers,terrain:{source:'elev',exaggeration:1}};
    }
    function close(){
      ++epoch;
      if(map){map.remove();map=null;}
      release?.(); release=null;
      container.replaceChildren();
      scene.hidden=true;
      toggle.textContent=open;
      toggle.setAttribute('aria-expanded','false');
      loaded=false;
    }
    async function start(){
      const id=++epoch;
      scene.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      toggle.textContent=t('Tanca el 3D','Cerrar 3D','Close 3D');
      fallback=false;
      status.hidden=false;
      status.textContent=t('Carregant el relleu…','Cargando el relieve…','Loading terrain…');
      goHome.disabled=tilt.disabled=true;
      const message=()=>{
        if(id!==epoch) return;
        fallback=true;
        status.hidden=false;
        status.textContent=t('Falten algunes imatges de detall. Es manté el mosaic de fons.',
          'Faltan algunas imágenes de detalle. Se mantiene el mosaico de fondo.',
          'Some detailed imagery is unavailable. The base mosaic remains visible.');
      };
      try{
        const [ml]=await Promise.all([import('./vendor/maplibre/maplibre-gl.mjs?v=6.22.0'),style()]);
        if(id!==epoch) return;
        const scheme='gelrel'+(++sequence);
        const dem=heights();
        const ortho=imagery(message);
        release=()=>{dem.stop();ml.removeProtocol(scheme);};
        ml.addProtocol(scheme,({url},controller)=>{
          const [kind,...bits]=url.split('://')[1].split('/');
          const [z,x,y]=bits.map(Number);
          if(controller.signal.aborted) throw aborted();
          return kind==='height'?dem.tile(z,x,y,controller.signal):ortho(kind,z,x,y,controller.signal);
        });
        map=new ml.Map({container,style:mapStyle(scheme),...camera(),maxPitch:68,maxZoom:17,minZoom:9,
          maxBounds:[[-.75,42.26],[1.55,43.15]],pixelRatio:Math.min(devicePixelRatio||1,1.8),
          renderWorldCopies:false,attributionControl:{compact:true},maxTileCacheZoomLevels:2});
        map.addControl(new ml.NavigationControl({visualizePitch:true}),'top-right');
        map.addControl(new ml.FullscreenControl({container:wrap}),'top-right');
        map.on('error',e=>{
          if(id!==epoch) return;
          if(e.sourceId==='ortho'||e.sourceId==='mosaic'){message();return;}
          if(e.sourceId==='elev'||!loaded){
            status.hidden=false;
            fallback=true;
            status.textContent=t('No s’ha pogut carregar tot el relleu. Tanca el 3D i torna-ho a provar.',
              'No se ha podido cargar todo el relieve. Cierra el 3D e inténtalo de nuevo.',
              'Some terrain is unavailable. Close the 3D view and try again.');
          }
        });
        map.on('pitchend',()=>{
          tilt.textContent=map.getPitch()<10?t('Inclina','Inclinar','Tilt'):t('Des de dalt','Desde arriba','Top view');
        });
        map.on('load',()=>{
          if(id!==epoch) return;
          loaded=true;
          status.hidden=!fallback;
          goHome.disabled=tilt.disabled=false;
          update(current);
        });
      }catch{
        if(id!==epoch) return;
        if(map){map.remove();map=null;}
        release?.(); release=null;
        status.textContent=t('No es pot iniciar el 3D. Pots seguir explorant el mapa de perímetres en 2D.',
          'No se puede iniciar el 3D. Puedes seguir explorando el mapa de perímetros en 2D.',
          '3D could not start. You can still explore glacier outlines on the 2D map.');
      }
    }
    update(index);
    update.pause=close; update.resume=()=>{if(scene.hidden)start()};
    return update;
  };
})();
