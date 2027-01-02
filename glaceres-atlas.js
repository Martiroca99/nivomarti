'use strict';
// Les capes conserven les geometries, les àrees i els enllaços del comparador.
window.atlesGlaceres = function ({sites, cryo, glaciers, rgi, polygons, jump, fmt}) {
  const lang = document.documentElement.lang.slice(0,2);
  const t = (ca, es, en) => lang === 'es' ? es : lang === 'en' ? en : ca;
  const root = document.getElementById('map');
  const box = document.createElement('div');
  box.className = 'gel-atles';
  root.before(box);
  const add = (parent, tag, cls, label) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (label) el.textContent = label;
    parent.append(el);
    return el;
  };
  const button = (parent, label, action) => {
    const b = add(parent,'button','',label);
    b.type = 'button';
    b.onclick = action;
    return b;
  };
  const head = add(box,'div','ga-head');
  const select = add(head,'select','');
  const all = t('Tot el Pirineu','Todo el Pirineo','All Pyrenees');
  select.setAttribute('aria-label',t('Localitza una glacera','Localiza un glaciar','Find a glacier'));
  select.add(new Option(all,''));
  sites.map(([name],i)=>({name,i})).sort((a,b)=>a.name.localeCompare(b.name,lang))
    .forEach(({name,i})=>select.add(new Option(name,String(i))));
  button(head,t('Vista general','Vista general','Overview'),reset);
  const compare = button(head,t('Compara','Compara','Compare'),()=>{
    if(select.value !== '') jump(Number(select.value));
  });
  const symbol = document.createElementNS('http://www.w3.org/2000/svg','svg');
  symbol.setAttribute('viewBox','0 0 24 24');
  symbol.setAttribute('aria-hidden','true');
  symbol.setAttribute('class','gx-icon');
  const outline = document.createElementNS(symbol.namespaceURI,'path');
  outline.setAttribute('d','M12 2V22 M9 5H3V19H9 M15 5H21V19H15 M6 12H9 M15 12H18');
  symbol.append(outline);
  compare.prepend(symbol);
  compare.disabled = true;
  box.append(root);
  const foot = add(box,'div','ga-foot');
  const layers = add(foot,'div','ga-years');
  const key = add(foot,'div','ga-key');
  const {map} = window.fonsGel({box,root,add,button,t});
  const labels = map.createPane('glacierNames');
  labels.style.zIndex = '550';
  labels.style.pointerEvents = 'none';
  const recent = new Map();
  cryo.forEach((f,i)=>{
    if(!f) return;
    const poly = L.polygon(f[4].map(p=>p.map(r=>r.map(([x,y])=>[y,x]))),{
      color:'#ff73bc',weight:2.6,fillOpacity:.25,bubblingMouseEvents:false,
      attribution:window.credit ? window.credit('cryopyr') : '<a href="https://doi.org/10.5281/zenodo.24463239">CryoPyr</a>'
    }).bindTooltip((i===3?'Maladeta oriental':sites[i][0])+' · '+fmt(f[1])+'\u00a0ha · 2023').on('click',()=>jump(i));
    recent.set(i,poly);
  });
  const points = L.layerGroup();
  const names = L.layerGroup();
  const inventory = sites.map(([name,,ha,,lat,lng,residual],i)=>({name,ha,lat,lng,residual,i})).filter(s=>s.ha!=null);
  const bounds = L.latLngBounds(sites.map(s=>s.slice(4,6)));
  let overviewZoom;
  function reset(){
    select.value = '';
    compare.disabled = true;
    overviewZoom = Infinity;
    map.fitBounds(bounds,{paddingTopLeft:[56,40],paddingBottomRight:[40,45],animate:false});
    overviewZoom = map.getZoom();
  }
  select.onchange = ()=>{
    if(select.value==='') return reset();
    const i = Number(select.value);
    compare.disabled = false;
    const shape = recent.get(i);
    if(shape) map.fitBounds(shape.getBounds(),{padding:[50,48],maxZoom:16,animate:false});
    else map.setView(sites[i].slice(4,6),15,{animate:false});
  };
  function toggle(parent,title,source,color,layer,enabled){
    const b = button(parent,'',()=>{
      if(map.hasLayer(layer)) map.removeLayer(layer);
      else layer.addTo(map);
      b.setAttribute('aria-pressed',String(map.hasLayer(layer)));
      if(layer===points) draw();
    });
    b.style.setProperty('--ink',color);
    add(b,'b','',title);
    if(source) add(b,'span','',source);
    b.setAttribute('aria-pressed',String(enabled));
    if(enabled) layer.addTo(map);
  }
  function historic(data,color,dash){
    const group = polygons(data,color);
    group.eachLayer(p=>p.setStyle({weight:2.3,dashArray:dash,fillOpacity:.045,fill:false}));
    return group;
  }
  toggle(layers,'2000','GLIMS','#ffcf54',historic(glaciers,'#ffcf54','8 3'),false);
  toggle(layers,'2011','RGI','#61ede9',historic(rgi,'#61ede9','3 3'),false);
  toggle(layers,'2023','CryoPyr','#ff73bc',L.layerGroup([...recent.values()]),true);
  toggle(key,'Moraine','', '#f4faff',points,true);
  add(key,'span','ga-ice',t('Glacera','Glaciar','Glacier'));
  add(key,'span','ga-rock',t('Gel residual','Hielo residual','Residual ice'));
  const hint = add(box,'div','ga-hint', t('Els números agrupen punts. Toca’ls per apropar el mapa.','Los números agrupan puntos. Tócalos para ampliar el mapa.','Select a numbered group to zoom in.'));
  function draw(){
    points.clearLayers();
    names.clearLayers();
    hint.hidden = true;
    if(!map.hasLayer(points)) return;
    const groups = [];
    // Agrupa segons la distància en pantalla, sense modificar els punts de l’inventari.
    for(const s of inventory){
      const xy = map.latLngToContainerPoint([s.lat,s.lng]);
      const near = groups.find(g=>g.xy.distanceTo(xy)<38);
      if(near) near.items.push(s);
      else groups.push({xy,items:[s]});
    }
    const size = map.getSize();
    const taken = groups.map(({xy})=>[xy.x-21,xy.y-21,xy.x+21,xy.y+21]);
    taken.push([0,0,56,95],[0,size.y-28,size.x,size.y]);
    for(const {items,xy} of groups){
      const s=items[0], pos=[s.lat,s.lng];
      const multi=items.length>1;
      const title=items.map(v=>v.name).join(' · ');
      const icon=L.divIcon({className:'ga-dot '+(multi?'ga-group':s.residual?'ga-residual':'ga-single'),
        html:multi?String(items.length):'',iconSize:multi?[36,36]:[32,32]});
      const marker=L.marker(pos,{icon,title,alt:title,keyboard:true}).addTo(points);
      marker.getElement().setAttribute('aria-label',title);
      if(multi){
        if(xy.x>=0&&xy.y>=0&&xy.x<=size.x&&xy.y<=size.y) hint.hidden=false;
        marker.on('click',()=>map.fitBounds(items.map(v=>[v.lat,v.lng]),{padding:[54,54],maxZoom:16,animate:false}));
      } else {
        marker.bindTooltip(s.name+' · '+fmt(s.ha)+'\u00a0ha · Moraine').on('click',()=>jump(s.i));
      }
      // Un grup no representa una sola glacera. Etiquetem només punts individuals en apropar-nos.
      if(multi || map.getZoom() <= overviewZoom || xy.x<0 || xy.y<0 || xy.x>size.x || xy.y>size.y) continue;
      const w=Math.ceil(s.name.length*7.9+21);
      for(const [x,y] of [[-w/2,-51],[-w/2,23],[23,-13],[-w-23,-13]]){
        const l=xy.x+x, top=xy.y+y, r=l+w, bottom=top+26;
        if(l<6||top<6||r>size.x-6||bottom>size.y-6||taken.some(([a,b,c,d])=>l<c+3&&r>a-3&&top<d+3&&bottom>b-3)) continue;
        const el=document.createElement('span');
        el.textContent=s.name;
        L.marker(pos,{pane:'glacierNames',interactive:false,keyboard:false,icon:L.divIcon({
          className:'ga-name',html:el,iconAnchor:[-x,-y],iconSize:[w,26]})}).addTo(names);
        taken.push([l,top,r,bottom]);
        break;
      }
    }
  }
  names.addTo(map);
  reset();
  map.on('moveend',draw);
  draw();
  return {map,box,select};
};

// Un mateix fons per als dos mapes de glaceres. Les instàncies són independents.
window.fonsGel = function ({box,root,add,button,t}) {
  const maxZoom = 20;
  const map = L.map(root,{scrollWheelZoom:false,zoomSnap:.25,zoomDelta:1,maxZoom});
  const osm = window.credit ? window.credit('osm') : '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap (ODbL)</a>';
  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:18,maxZoom,attribution:osm});
  // Les fotos van en un panell independent, sense el filtre blau del topogràfic.
  const baseBar = document.createElement('div');
  baseBar.className = 'ga-bases';
  root.before(baseBar);
  const choices = add(baseBar,'div','ga-switch');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label',t('Fons del mapa','Fondo del mapa','Basemap'));
  const photo = button(choices,t('Ortofoto','Ortofoto','Aerial'),()=>setBase(true));
  const topo = button(choices,t('Topogràfic','Topográfico','Map'),()=>setBase(false));
  const note = add(box,'div','ga-note');
  note.setAttribute('role','status');
  const caption = t('En fer zoom veuràs les ortofotos del PNOA i de l’IGN francès. La data del vol pot diferir de l’any dels perímetres.',
    'Al acercarte verás las ortofotos del PNOA y del IGN francés. La fecha del vuelo puede diferir del año de los perímetros.',
    'Zoom in for aerial photos from PNOA and IGN France. Flight dates may differ from the outline years.');
  const warning = t('En algunes zones es mostra la imatge de conjunt perquè no ha arribat l’ortofoto de detall.',
    'En algunas zonas se muestra la imagen general porque no se ha cargado la ortofoto de detalle.',
    'Some detailed tiles are unavailable. The overview image remains visible in those areas.');
  const pane = map.createPane('glacierPhotos');
  pane.style.zIndex = '220';
  pane.style.pointerEvents = 'none';
  const options = {pane:'glacierPhotos',maxZoom,noWrap:true,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:2};
  const smooth = layer=>window.senseRatlles ? window.senseRatlles(layer) : layer;
  const icgc = 'https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW/{z}/{x}/{y}.png';
  // Una imatge petita fixa, la base de l'ICGC i el mosaic local fins al seu últim nivell.
  // Les tres es mantenen mentre es mou el mapa i mentre arriba el detall dels dos IGN.
  const folder = 'img/fons-regions/';
  const preview = L.imageOverlay(folder+'pirineu.webp',[[42.03297433244139,-1.40625],[43.32517767999294,3.515625]],{
    pane:options.pane,zIndex:0,attribution:window.credit ? window.credit('icgc-orto s2') : 'ICGC · PNOA · Copernicus Sentinel-2'
  });
  const imagery = L.layerGroup([
    preview,
    smooth(L.tileLayer(icgc,{...options,maxNativeZoom:12,zIndex:1}))
  ]);
  const json = url=>fetch(url).then(r=>{ if(!r.ok) throw Error(r.status); return r.json(); });
  json(folder+'llista.json').then(index=>{
    const Mosaic = L.TileLayer.extend({
      _isValidTile(c){ return this.options.tiles.has(c.z+'/'+c.x+'/'+c.y) && L.TileLayer.prototype._isValidTile.call(this,c); }
    });
    // «entorn» evita els rectangles de canvi de color al voltant del Pirineu.
    for(const name of ['entorn','regions']){
      const tiles = new Set(Object.entries(index[name]).flatMap(([z,keys])=>keys.map(k=>z+'/'+k)));
      const levels = Object.keys(index[name]).map(Number);
      imagery.addLayer(smooth(new Mosaic(folder+name+'/{z}/{x}/{y}.webp',{
        ...options,tiles,minNativeZoom:Math.min(...levels),maxNativeZoom:Math.max(...levels),
        maxZoom:name==='entorn' ? 12 : maxZoom,zIndex:name==='entorn' ? 2 : 3
      })));
    }
  }).catch(()=>{}); // La base de l'ICGC i les ortofotos són independents d'aquest índex.

  // Una peça de la frontera pot contenir dos països. Retallem per geometria,
  // mai pel color: el blanc del gel és informació. No cal llegir els píxels.
  const wmts = '?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&FORMAT=image/jpeg&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}';
  // El TMS del PNOA numera les files des del sud, a l'inrevés que el WMTS francès.
  const pnoa = 'https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{south}.jpeg';
  const ign = 'https://data.geopf.fr/wmts'+wmts+'&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM';
  const sources = new Map([['arago/',pnoa],['luchon-navarra/',ign],['catalunya-nord-arieja/',ign]]);
  const regions = window.regionsMapa ? window.regionsMapa(json) : json('dades/regions.geojson');
  let unavailable = false;
  function describe(){
    // L'avís general de Leaflet només veu les rajoles externes, no la foto pròpia.
    const picture = preview.getElement();
    root.classList.toggle('ga-preview',!!(map.hasLayer(imagery) && picture && picture.naturalWidth &&
      map.getZoom()!=null && preview.getBounds().contains(map.getCenter())));
    const missing = unavailable || root.querySelector('.leaflet-tile.ga-missing');
    const text = map.hasLayer(imagery) ? (map.getZoom()>=12.5 && missing ? warning : caption) : '';
    if(note.textContent!==text) note.textContent=text;
  }
  regions.then(({features})=>{
    const zones = features.filter(f=>sources.has(f.properties.href)).flatMap(f=>
      f.geometry.coordinates.map(([ring])=>({url:sources.get(f.properties.href),ring})));
    if(!zones.length) throw Error('regions');
    let level, projected;
    const Detail = L.GridLayer.extend({
      createTile(c,done){
        const tile = document.createElement('canvas');
        tile.width=tile.height=256;
        const ctx = tile.getContext('2d');
        const origin = c.scaleBy(this.getTileSize());
        const bounds = L.bounds(origin,origin.add(this.getTileSize()));
        if(level!==c.z){
          level=c.z;
          projected=zones.map(({url,ring})=>({url,points:ring.map(([x,y])=>map.project([y,x],level))}));
        }
        const clips = new Map();
        for(const {url,points} of projected){
          const polygon=L.PolyUtil.clipPolygon(points,bounds);
          if(polygon.length<3) continue;
          if(!clips.has(url)) clips.set(url,new Path2D());
          const path=clips.get(url);
          polygon.forEach(({x,y},i)=>path[i?'lineTo':'moveTo'](x-origin.x,y-origin.y));
          path.closePath();
        }
        const draw = (path,url)=>new Promise(resolve=>{
          const img=new Image();
          img.onload=()=>{
            ctx.save();
            if(path) ctx.clip(path);
            ctx.drawImage(img,0,0,256,256);
            ctx.restore();
            resolve();
          };
          img.onerror=()=>{
            if(url!==icgc) { url=icgc; img.src=L.Util.template(url,c); return; }
            tile.classList.add('ga-missing');
            resolve();
          };
          img.src=L.Util.template(url,{...c,south:2**c.z-1-c.y});
        });
        if(!clips.size) clips.set(icgc,null);
        Promise.all([...clips].map(([url,path])=>draw(path,url))).then(()=>done(null,tile));
        return tile;
      }
    });
    const detail=smooth(new Detail({...options,minZoom:13,maxNativeZoom:18,zIndex:4,
      attribution:window.credit ? window.credit('bdortho osm') : 'PNOA · IGN France BD ORTHO · '+osm}));
    detail.on('load',describe);
    imagery.addLayer(detail);
  }).catch(()=>{ unavailable=true; describe(); });
  function setBase(show){
    topo.setAttribute('aria-pressed',String(!show));
    photo.setAttribute('aria-pressed',String(show));
    note.hidden=!show;
    map.removeLayer(show ? streets : imagery);
    map.addLayer(show ? imagery : streets);
    describe();
  }
  preview.on('load',describe);
  setBase(true);
  map.on('moveend',describe);
  if(window.mapaDosDits) window.mapaDosDits(map);
  L.control.scale({imperial:false,maxWidth:90}).addTo(map);
  return {map};
};
