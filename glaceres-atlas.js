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
  const compare = button(head,t('Compara','Compara','Compare')+' ↗',()=>{
    if(select.value !== '') jump(Number(select.value));
  });
  compare.disabled = true;
  box.append(root);
  const foot = add(box,'div','ga-foot');
  const layers = add(foot,'div','ga-years');
  const key = add(foot,'div','ga-key');
  const map = L.map(root,{scrollWheelZoom:false,zoomSnap:.25,zoomDelta:1,maxZoom:18});
  const osm = window.credit ? window.credit('osm') : '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap (ODbL)</a>';
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:osm}).addTo(map);
  // Les fotos van en un panell independent, sense el filtre blau del topogràfic.
  const baseBar = document.createElement('div');
  baseBar.className = 'ga-bases';
  root.before(baseBar);
  const choices = add(baseBar,'div','ga-switch');
  choices.setAttribute('role','group');
  choices.setAttribute('aria-label',t('Fons del mapa','Fondo del mapa','Basemap'));
  const topo = button(choices,t('Topogràfic','Topográfico','Map'),()=>setBase(false));
  const photo = button(choices,t('Ortofoto','Ortofoto','Aerial'),()=>setBase(true));
  const note = add(box,'div','ga-note');
  note.setAttribute('role','status');
  const caption = t('La data del vol pot diferir de l’any dels perímetres.','La fecha del vuelo puede diferir del año de los perímetros.','Flight dates may differ from the outline years.');
  const warning = t('Falten imatges. Es manté el mapa de fons.','Faltan imágenes. Se mantiene el mapa de fondo.','Some imagery is missing. The map remains underneath.');
  const pane = map.createPane('glacierPhotos');
  pane.style.zIndex = '220';
  pane.style.pointerEvents = 'none';
  const options = {pane:'glacierPhotos',tileSize:512,maxZoom:18,updateWhenIdle:true,
    updateWhenZooming:false,keepBuffer:1,version:'1.3.0',format:'image/png',transparent:true};
  const spain = L.tileLayer.wms('https://www.ign.es/wms-inspire/pnoa-ma',{
    ...options,layers:'OI.OrthoimageCoverage',zIndex:1,
    attribution:window.credit ? window.credit('pnoa') : '© IGN España · PNOA'
  });
  const france = L.tileLayer.wms('https://data.geopf.fr/wms-r/wms',{
    ...options,layers:'ORTHOIMAGERY.ORTHOPHOTOS',zIndex:2,
    attribution:'<a href="https://geoservices.ign.fr/bdortho">© IGN France · BD ORTHO</a>'
  });
  const imagery = L.layerGroup([spain,france]);
  for(const layer of [spain,france]){
    layer.on('tileerror',()=>{ if(map.hasLayer(imagery)) note.textContent=warning; });
  }
  function setBase(show){
    topo.setAttribute('aria-pressed',String(!show));
    photo.setAttribute('aria-pressed',String(show));
    note.hidden=!show;
    note.textContent=show?caption:'';
    if(show) imagery.addTo(map);
    else if(map.hasLayer(imagery)) map.removeLayer(imagery);
  }
  setBase(false);
  if(window.mapaDosDits) window.mapaDosDits(map);
  L.control.scale({imperial:false,maxWidth:90}).addTo(map);
  const labels = map.createPane('glacierNames');
  labels.style.zIndex = '550';
  labels.style.pointerEvents = 'none';
  const recent = new Map();
  cryo.forEach((f,i)=>{
    if(!f) return;
    const poly = L.polygon(f[4].map(p=>p.map(r=>r.map(([x,y])=>[y,x]))),{
      color:'#ff73bc',weight:2.6,fillOpacity:.25,bubblingMouseEvents:false,
      attribution:window.credit ? window.credit('cryopyr') : '<a href="https://doi.org/10.5281/zenodo.24463239">CryoPyr</a>'
    }).bindTooltip((i===3?'Maladeta oriental':sites[i][0])+' · '+fmt(f[1])+' ha · 2023').on('click',()=>jump(i));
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
        marker.bindTooltip(s.name+' · '+fmt(s.ha)+' ha · Moraine').on('click',()=>jump(s.i));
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
};
