/* Fites documentals. Cada pas correspon a un document o una observació,
   mai a una interpolació entre inventaris. La base WMS és EPSG:4326. */
window.gelViatge=function(ctx){
  'use strict';
  const {root,el,t,button,link,fmt,sites,sectors,go,changed}=ctx;
  const h=window.gelArxiu(t);
  const title=t('Viatge en el temps','Viaje en el tiempo','Time travel');
  const historic=t('Petita Edat de Gel','Pequeña Edad de Hielo','Little Ice Age');
  const outline=t('Perímetre','Perímetro','Outline');
  const foreground=t('Fotografia','Fotografía','Photograph');
  const photo=t('Ortofoto','Ortofoto','Aerial photo');
  const now=t('Fons','Fondo','Backdrop');
  const start=t('Reprodueix','Reproduce','Play'),pause=t('Pausa','Pausa','Pause');
  const path=h.assets;
  const panel=el(root,'div','gt-main');
  const media=el(panel,'div','gt-image');
  const image=el(media,'img');
  const satellite=el(media,'div','gt-scene');
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 960 640');
  svg.setAttribute('aria-hidden','true');media.append(svg);
  const badge=el(media,'span','gt-year');
  const base=el(media,'span','gt-base');
  const err=el(media,'span','gt-fail',t('Imatge no disponible','Imagen no disponible','Image unavailable'));
  err.hidden=true;
  const notes=el(panel,'div','gt-notes');
  const meta=el(notes,'div','gt-meta');
  const name=el(notes,'h3');
  const fact=el(notes,'strong');
  const text=el(notes,'p');
  const more=el(notes,'div','gt-more');
  const controls=el(root,'div','gt-player');
  const previous=button(controls,'',()=>jump(pos-1));
  const play=button(controls,start,toggle);
  const next=button(controls,'',()=>jump(pos+1));
  const slider=el(controls,'input');
  slider.type='range';slider.min='0';slider.step='1';
  slider.setAttribute('aria-label',title);
  slider.oninput=()=>jump(+slider.value);
  const row=el(root,'div','gt-steps');
  row.setAttribute('role','group');row.setAttribute('aria-label',title);
  const sources=el(root,'div','gx-links g-fonts');
  const note=el(root,'p','gx-note',t(
    'Els passos són documents de dates diferents. Els intervals no són regulars i cada inventari aplica el seu propi criteri.',
    'Los pasos corresponden a documentos de distintas fechas. Los intervalos son irregulares y cada inventario aplica su propio criterio.',
    'The steps represent individual records. Time intervals vary and each inventory uses its own methods.'));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  for(const [b,d,label] of [[previous,'M15 5L8 12L15 19',t('Anterior','Anterior','Previous')],[next,'M9 5L16 12L9 19',t('Següent','Siguiente','Next')]]){
    ctx.icon(b,d);b.setAttribute('aria-label',label);
  }
  let idx=ctx.index,steps=[],pos=0,timer;
  const ll=polys=>polys.flatMap(p=>p.map(line=>line.map(([x,y])=>[y,x])));
  const toArchive=i=>()=>go('memoria',i,{h:'sector'});
  function build(i){
    const fr=sites[i][1]==='FR';
    const credits=h.aerialCredit(fr);
    const latest=fr?'IGN · '+t('mosaic','mosaico','mosaic'):'PNOA 2024';
    const aerial=(v,extended=false)=>path+(extended&&h.contexts[i]?'circ-'+i:'vol-'+i+'-'+v)+'.webp';
    const entries=[];
    const carto=(year,label,kind,value,desc,lines,refs,action,options={})=>{
      const wide=!!h.contexts[i];
      entries.push({year,label,kind,value,desc,lines,refs:[...refs,...credits],action,src:aerial(1,wide),
        bounds:wide?h.contexts[i]:h.boxes[i],background:latest,...options});
    };
    const open=toArchive(i);
    const peg=window.gelMaximHistoric(i);
    if(i===2){
      carto(1850,'≈1850',historic,fmt(112.6)+' ± 10 ha',
        t('Les morrenes permeten reconstruir el límit d’Ossoue. El marge correspon a tota la superfície estimada.','Las morrenas permiten reconstruir el límite de Ossoue. El margen corresponde a toda el área estimada.','Moraines mark Ossoue’s former extent. The uncertainty refers to the entire reconstructed area.'),
        [h.ossoue1850],[['R. Marti et al. (2015) · Fig. 6–7',h.source+11],['CC BY 3.0',h.cc]],open,{approx:true});
    }else if(peg.record){
      const [n,,area,,polys]=peg.record;
      carto(1850,'≈1850',historic,fmt(+(area/10000).toFixed(1))+' ha',
        n+'. '+([7,17].includes(i)?t('El contorn històric engloba les Oulettes i el Petit Vignemale.','El contorno histórico agrupa Oulettes y Petit Vignemale.','The historic outline includes both Oulettes and Petit Vignemale.'):
          t('Reconstrucció de l’extensió màxima local. La data exacta pot variar.','Reconstrucción de la extensión máxima local. La fecha exacta puede variar.','Reconstructed local maximum. The exact date varies.')),
        ll(polys),[['Mourey et al. (2026)',peg.study],['Figshare · '+peg.fid,peg.data],['CC BY 4.0',peg.license]],
        ()=>go('memoria',i,{h:'1850',pid:peg.fid,pl:5}),{approx:true});
    }else if(h.arcs[i]){
      carto(1850,t('PEG','PEH','LIA'),historic,t('Morrenes','Morrenas','Moraines'),
        t('Trams de morrena sense datació exacta. La línia és orientativa i no permet calcular una superfície.','Tramos de morrena sin fecha exacta. La línea es orientativa y no permite calcular un área.','Undated sections of moraine. These approximate lines cannot be used to calculate an area.'),
        h.arcs[i],[['ERHIN · MITECO · p. 11',h.moraineURL]],open,{approx:true,open:true});
    }
    if(i===1||i===11){
      const ids=i===1?[58,59]:[86,87],r=ctx.items.find(v=>v[0]===ids[0]);
      const ha=i===1?267:32.4;
      entries.push({year:1850,label:t('PEG','PEH','LIA'),kind:historic,value:fmt(ha)+' ha',background:latest,
        src:aerial(1),refs:[['Jordi Camins · OPCC '+ids.join(' + '),ctx.linkFor(r)],...credits],action:()=>go('fitxa',i,{id:r[0]}),
        desc:(i===1?t('Els dos pisos del Mont Perdut','Los dos pisos de Monte Perdido','The two levels of Monte Perdido'):t('Els Inferns central i occidental','Infiernos central y occidental','Central and western Infiernos'))+
          t(' formaven una sola unitat. Imatge de context actual.',' formaban una sola unidad. Imagen de contexto actual.',' formed a single ice body. Modern context photo.')});
    }
    if(i===1)carto(1874,'1874','F. Schrader','Marboré',
      t('El traçat de 1874 també abraça el Cilindre i el Marboré. Es manté obert allà on el mapa no es pot llegir.','El trazado de 1874 incluye también el Cilindro y Marboré. Se deja abierto donde no se puede leer el mapa.','The 1874 line also covers Cilindro and Marboré. Gaps remain where the map is unreadable.'),
      [h.marbore],[['Schrader · López-Moreno et al. (2016)',h.article(10,681,2016,4)],['CC BY 3.0',h.cc]],open,{approx:true,open:true});
    for(const limit of ctx.limitsVol[i]||[]){
      const early=limit.year===1956||limit.year===1957;
      if(!limit.rings.length)continue;
      carto(limit.year,'≈'+limit.year,outline,limit.source,
        t('Traçat aproximat digitalitzat a partir de cartografia publicada.','Trazado aproximado digitalizado a partir de cartografía publicada.','Approximate outline digitised from published mapping.'),
        limit.rings.map(r=>r.map(([x,y])=>[y,x])),[[limit.source,'#fonts-vols']],open,
        {approx:true,...(early?{bounds:h.boxes[i],src:aerial(0),background:'AMS 1956–57'}:{})});
    }
    const pair=h.archivePairs[i];
    if(pair)for(const y of i===11?[2016,2018,2022]:pair.years){
      entries.push({year:y,label:String(y),kind:i===4?t('Dron','Dron','Drone'):foreground,
        src:path+pair.file+'-'+y+'.webp',desc:pair.note,refs:pair.credits,
        value:pair.years.join(' – '),action:()=>go('memoria',i,{h:'sector',mid:+(y===2018),wipe:y===pair.years[1]?0:100})});
    }
    for(const y of fr?[1950]:[1956,2024]){
      if(entries.some(s=>s.background==='AMS 1956–57')&&y===1956)continue;
      const lbl=fr?'1950–65':y===1956?'1956–57':'2024';
      entries.push({year:y,label:lbl,kind:photo,value:fr?'IGN France':y===1956?'AMS · B':'PNOA',
        desc:t('El nord és a dalt. La neu estacional pot amagar el límit del gel.','El norte está arriba. La nieve estacional puede ocultar el límite del hielo.','North is up. Seasonal snow can hide the edge of the ice.'),
        src:aerial(y===2024?1:0),refs:credits,action:()=>go('memoria',i,{h:'sector',aerial:1,wipe:y===2024?0:100})});
    }
    for(const y of [2000,2011,2023]){
      const d=sectors[i][y];
      if(!d?.polys.length)continue;
      const detail=i===3?t('Només es mostra el cos oriental.','Solo se muestra el cuerpo oriental.','Only the eastern ice body is shown.'):
        t('El contorn correspon a l’inventari. La data del fons és independent.','El contorno corresponde al inventario. La fecha del fondo es independiente.','The line comes from the inventory. The background image has its own date.');
      carto(y,String(y),ctx.source[y],fmt(d.ha)+' ha',detail,ll(d.polys),[h.layerSources[y]],()=>go('canvi',i));
    }
    entries.push({year:2026,label:'2026',kind:'Sentinel-2 · 10 m',value:'29.08.2026',sat:true,
      src:'dades/gel-satellit/'+i+'.webp',
      desc:t('Color natural de final d’estiu. El blanc pot ser neu, gel o núvols. No delimita la glacera.','Color natural de final de verano. El blanco puede ser nieve, hielo o nubes. No delimita el glaciar.','Late summer in natural colour. White can mean snow, ice or cloud. It does not define the glacier boundary.'),
      refs:[['Copernicus Sentinel-2 L2A · 29.08.2026','https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/S2A_'+(i===16?'31TCH_20260829_1':'30TYN_20260829_0')+'_L2A'],
        ['Contains modified Copernicus Sentinel data (2026)','https://dataspace.copernicus.eu/terms-and-conditions']],
      action:()=>go('satellit',i,{s2a:0,s2b:2026})});
    return entries.sort((a,b)=>a.year-b.year);
  }
  function overlay(s){
    svg.replaceChildren();
    if(!s.lines)return false;
    const [south,west,north,east]=s.bounds;
    let cropped=false;
    const d=s.lines.map(points=>'M'+points.map(([lat,lon])=>{
      if(lat<south||lat>north||lon<west||lon>east)cropped=true;
      return (960*(lon-west)/(east-west)).toFixed(2)+','+(640*(north-lat)/(north-south)).toFixed(2)
    }).join('L')+(s.open?'':'Z')).join(' ');
    const color=s.approx?'#ffda68':s.year===2023?'#ff73ab':'#68f3ff';
    for(const edge of [true,false]){
      const p=document.createElementNS(svg.namespaceURI,'path');
      p.setAttribute('d',d);p.setAttribute('stroke',edge?'#112842':color);
      p.setAttribute('stroke-width',edge?9:5);
      p.setAttribute('fill',s.open||edge?'none':color);p.setAttribute('fill-opacity','.21');p.setAttribute('fill-rule','evenodd');
      if(s.approx)p.setAttribute('stroke-dasharray','18 9');
      svg.append(p);
    }
    return cropped;
  }
  function show(k){
    pos=k;
    const s=steps[k];
    badge.textContent=s.label;
    name.textContent=sites[idx][0];
    fact.textContent=s.value;
    text.textContent=s.desc;
    meta.textContent=(k+1)+' / '+steps.length+'  ·  '+s.kind;
    err.hidden=true;
    image.hidden=!!s.sat;satellite.hidden=!s.sat;
    const alt=[sites[idx][0],s.kind,s.label].join(' · ');
    image.alt=alt;
    image.classList.toggle('gt-archive',!s.bounds);
    if(s.sat){
      satellite.setAttribute('role','img');satellite.setAttribute('aria-label',alt);
      const tmp=new Image();
      tmp.onerror=()=>{if(s===steps[pos])err.hidden=false};
      tmp.src=s.src;satellite.style.backgroundImage='url("'+s.src+'")';
    }else if(image.getAttribute('src')!==s.src)image.src=s.src;
    const cropped=overlay(s);
    base.hidden=!s.background;
    base.textContent=!s.background?'':(cropped?t('Retall','Recorte','Crop')+' · ':'')+now+' · '+s.background;
    more.replaceChildren();
    button(more,s.sat?t('Altres estius','Otros veranos','Other summers'):t('Veure el detall','Ver detalle','View detail'),s.action);
    previous.disabled=!k;next.disabled=k===steps.length-1;
    slider.value=String(k);slider.setAttribute('aria-valuetext',s.label+' · '+s.kind);
    for(const [i,b] of [...row.children].entries())b.setAttribute('aria-pressed',String(i===k));
    const b=row.children[k];
    row.scrollLeft=b.offsetLeft+b.offsetWidth/2-row.clientWidth/2;
    sources.replaceChildren();
    link(sources,t('Fonts','Fuentes','Sources'),'#fonts');
    for(const [label,url] of s.refs){
      if(url)link(sources,label,url);
      else el(sources,'span','',label);
    }
    changed();
  }
  image.onerror=()=>{if(!image.hidden)err.hidden=false};
  image.onload=()=>err.hidden=true;
  function stop(){
    clearInterval(timer);timer=null;play.textContent=start;play.setAttribute('aria-pressed','false');
  }
  function jump(k){stop();show(k)}
  function toggle(){
    if(timer){stop();return}
    if(pos===steps.length-1)show(0);
    play.textContent=pause;play.setAttribute('aria-pressed','true');
    timer=setInterval(()=>{
      if(root.hidden||document.hidden){stop();return}
      show(pos+1);if(pos===steps.length-1)stop();
    },reduced.matches?5500:4000);
  }
  function update(i){
    stop();idx=i;steps=build(i);row.replaceChildren();slider.max=String(steps.length-1);
    steps.forEach((s,k)=>{
      const b=button(row,s.label,()=>jump(k));
      b.setAttribute('aria-label',s.label+' · '+s.kind);
      el(b,'small','',s.kind);
    });
    show(0);
  }
  update(idx);
  update.pause=stop;
  update.state=()=>({fita:pos});
  update.restore=p=>{
    const v=+p.get('fita');jump(Number.isInteger(v)&&steps[v]?v:0);
  };
  return update;
};
