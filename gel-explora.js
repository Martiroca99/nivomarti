/* Només es carrega a glaceres.html. Les dades geomètriques són les del comparador. */
window.gelExplora = function(ctx){
  'use strict';
  const {sites,cryo,glaciers,groups,rgi,second,fmt} = ctx;
  const lang = document.documentElement.lang.slice(0,2);
  const t = (ca,es,en) => lang==='en'?en:lang==='es'?es:ca;
  const shell=document.getElementById('explora-gel');
  const el=(parent,tag,cls,label)=>{
    const node=document.createElement(tag);
    if(cls) node.className=cls;
    if(label!=null) node.textContent=label;
    parent.append(node);
    return node;
  };
  function button(parent,label,fn,cls='gx-btn'){
    const b=el(parent,'button',cls,label);
    b.type='button';
    b.onclick=fn;
    return b;
  }
  function select(parent,label,options,fn){
    const sel=el(parent,'select','gx-select');
    sel.setAttribute('aria-label',label);
    options.forEach(([v,name])=>sel.add(new Option(name,v)));
    sel.onchange=()=>fn(sel.value);
    return sel;
  }
  function link(parent,text,url){
    const a=el(parent,'a','',text);
    a.href=url.startsWith('#')?location.pathname+location.search+url:url;
    return a;
  }
  // Cada eina cita només els inventaris i els estudis que utilitza.
  const doi={2000:'10.7265/N5V98602',2011:'10.7265/N5-RGI-60',2023:'10.5281/zenodo.24463239'};
  const article='https://doi.org/10.1007/s10113-024-02333-1';
  function references(root){
    const row=el(root,'div','gx-links g-fonts');
    link(row,t('Fonts','Fuentes','Sources'),'#fonts');
    return row;
  }
  function outlines(row,years){
    row.replaceChildren(row.firstElementChild);
    for(const y of years){
      link(row,source[y]+' ('+y+')','https://doi.org/'+doi[y]);
    }
    if(years.includes(2023)){
      link(row,'Izagirre et al. (2024) · IPE-CSIC',article);
      link(row,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
    }
  }
  function otherSources(key,root){
    const row=references(root);
    link(row,'GLIMS · RGI · CryoPyr','#fonts-limits');
    if(key==='imatges')link(row,t('Contorns històrics','Contornos históricos','Historical outlines'),'#fonts-vols');
    link(row,key==='relleu'?t('Ortofotos i relleu','Ortofotos y relieve','Orthophotos and terrain'):'PNOA · IGN France','#fonts-mapes');
  }
  function icon(parent,d){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('class','gx-icon');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);
    svg.append(path);
    parent.prepend(svg);
    return svg;
  }
  function name(i){
    return i===3?t('Maladeta oriental','Maladeta oriental','Eastern Maladeta'):sites[i][0];
  }
  // CryoPyr no delimita la Maladeta occidental el 2023. Només comparem el cos oriental.
  const sectors=sites.map(([label,co,ha,aspect],i)=>{
    const old=(db,ids)=>{
      const rows=ids.map(k=>db[k]).filter(row=>i!==3 || row[0]==='Maladeta E');
      return {ha:rows.reduce((n,f)=>n+f[1]*100,0),polys:rows.map(f=>f[2])};
    };
    const f=cryo[i];
    return {i,aspect,thickness:f?window.fitxesGel?.gruixPerNom?.(f[0]):null,
      2000:old(glaciers,groups[i]),2011:old(rgi,second[i]),
      2023:f?{ha:f[1],polys:f[4],min:f[2],max:f[3]}:null};
  });
  const periods=[[2000,2023],[2011,2023],[2000,2011]];
  const options=periods.map(([a,b],k)=>[k,a+' – '+b]);
  const source={2000:'GLIMS',2011:'RGI 6.0',2023:'CryoPyr'};
  const periodNote=t(
    'Els límits provenen d’inventaris diferents. Les discrepàncies locals poden reflectir diferències de cartografia. A la Maladeta només es compara el cos oriental.',
    'Los límites proceden de inventarios distintos. Las discrepancias locales pueden reflejar diferencias cartográficas. En la Maladeta solo se compara el cuerpo oriental.',
    'Outlines come from different inventories. Local differences may reflect mapping methods. Only Eastern Maladeta is compared.');
  const missing=t('CryoPyr no en publica cap perímetre el 2023. El darrer contorn disponible és del 2011. Això no indica que el gel hagi desaparegut.',
    'CryoPyr no publica un perímetro de 2023 para este sector. El último contorno es de 2011. Esto no indica que el hielo haya desaparecido.',
    'CryoPyr has no 2023 outline for this sector. The latest one is from 2011. This does not mean the ice has disappeared.');
  // Un fragment per eina. Els cinc grups no canvien les adreces que ja s'han compartit.
  const defaultTool='canvi';
  const groupsUI=[
    ['explora',t('Explora','Explora','Explore'),'M3 5 9 3 15 5 21 3V19L15 21 9 19 3 21Z M9 3V19M15 5V21',[
      ['canvi',t('Canvis','Cambios','Changes')],
      ['mapa',t('Mapa','Mapa','Map'),'gelVisita'],['ortos',t('Ortofotos','Ortofotos','Aerials')],
      ['relleu','3D','gelRelleu'],['parella',t('Dues glaceres','Dos glaciares','Two glaciers'),'gelParella']]],
    ['evolucio',t('Evolució','Evolución','Evolution'),'M3 4V20H21 M6 7L11 12L15 9L21 16 M16 16H21V11',[
      ['viatge',t('Viatge en el temps','Viaje en el tiempo','Time travel'),'gelViatge'],
      ['imatges',t('Animació','Animación','Animation'),'gelImatges'],
      ['seccio',t('Perfil i gruix','Perfil y espesor','Profile & thickness'),'gelSeccio']]],
    ['historia',t('Història','Historia','History'),'M3 5V10H8 M3 10 A9 9 0 1 1 4 17 M12 7V12L16 14',[
      ['memoria',t('Història','Historia','History'),'gelMemoria']]],
    ['clima',t('Clima','Clima','Climate'),'M6 4V20 M2 8L10 16 M2 16L10 8 M17 4a2 2 0 0 1 2 2v8a4 4 0 1 1-4 0V6a2 2 0 0 1 2-2Z M17 10v7',[
      ['clima',t('Temperatura, pluja i neu','Temperatura, lluvia y nieve','Temperature, rain & snow')],
      ['satellit',t('Satèl·lit','Satélite','Satellite')+' · Sentinel-2','gelSatellit']]],
    ['dades',t('Dades','Datos','Data'),'M4 20V12H8V20Z M10 20V4H14V20Z M16 20V8H20V20Z',[
      ['fitxa',t('Fitxes','Fichas','Profiles'),'gelFitxa'],['ranquing',t('Rànquing','Ranking','Ranking')],
      ['compara',t('Compara','Compara','Compare'),'gelCompara'],['baixades',t('Descarrega','Descarga','Export')]]]
  ];
  const head=el(shell,'div','gx-head');
  el(head,'h2','',t('Glaceres al detall','Glaciares al detalle','Glaciers in detail'));
  const sitePicker=select(head,t('Sector de la glacera','Sector del glaciar','Glacier sector'),[],v=>ctx.select(+v));
  let index=ctx.index,active,token=0;
  // Desament local opcional. Una adreça compartida sempre té prioritat.
  const pref='glaceres.v1.';
  function read(k){try{return JSON.parse(localStorage.getItem(pref+k))}catch{return null}}
  function save(k,v){try{localStorage.setItem(pref+k,JSON.stringify(v))}catch{}}
  const saved=read('estrelles');
  const stars=new Set(Array.isArray(saved)?saved.filter(v=>Number.isInteger(v)&&sites[v]):[]);
  const star=button(head,'',()=>{
    if(stars.has(index))stars.delete(index);else stars.add(index);
    save('estrelles',[...stars]);fill();favorite();
    sections.get('canvi').update?.favorites?.();
  },'gx-star');
  icon(star,'M12 2L15.1 8.3L22 9.3L17 14.2L18.2 21L12 17.8L5.8 21L7 14.2L2 9.3L8.9 8.3Z');
  function favorite(){
    star.setAttribute('aria-pressed',String(stars.has(index)));
    star.title=(stars.has(index)?t('Treu de les preferides','Quita de favoritos','Remove from favourites'):t('Desa a les preferides','Añade a favoritos','Add to favourites'))+' · '+sites[index][0];
    star.setAttribute('aria-label',star.title);
  }
  function fill(){
    sitePicker.replaceChildren();
    for(const on of [true,false]){
      const ids=sites.map((_,i)=>i).filter(i=>stars.has(i)===on);
      if(!ids.length)continue;
      const parent=stars.size?el(sitePicker,'optgroup'):sitePicker;
      if(stars.size)parent.label=on?t('Preferides','Favoritos','Favourites'):t('Altres glaceres','Otros glaciares','Other glaciers');
      for(const i of ids)parent.append(new Option((on?'★ ':'')+sites[i][0],i));
    }
    sitePicker.value=index;
  }
  fill();favorite();
  const nav=el(shell,'div','gx-tabs'),sub=el(shell,'div','gx-menu');
  nav.setAttribute('role','group');
  nav.setAttribute('aria-label',t('Eines de glaceres','Herramientas de glaciares','Glacier tools'));
  const sections=new Map(),menus=[];
  for(const [id,title,path,entries] of groupsUI){
    const group={last:entries[0][0]};
    const main=group.main=button(nav,title,()=>open(group.last,true),'gx-tab');
    main.dataset.group=id;
    icon(main,path);
    const menu=group.menu=el(sub,'div','gx-tools');
    menu.hidden=true;menu.id='gel-grup-'+id;menu.setAttribute('role','group');menu.setAttribute('aria-label',title);
    main.setAttribute('aria-controls',menu.id);
    menus.push(group);
    for(const [key,label,module] of entries){
      if(key==='ortos'){button(menu,label,()=>ctx.jump(index),'gx-tool').setAttribute('aria-controls','compare');continue}
      const b=entries.length===1?main:button(menu,label,()=>open(key,true),'gx-tool');
      if(key==='canvi')icon(b,'M3 9 12 4 21 9 12 14Z M3 13 12 18 21 13 M3 17 12 22 21 17');
      const root=el(shell,'div','gx-panel');
      root.id='gel-eina-'+key;root.hidden=true;
      b.setAttribute('aria-controls',root.id);
      sections.set(key,{b,root,module,key,group});
    }
  }
  function downloads({root}){
    el(root,'h3','',t('Dades i publicacions','Datos y publicaciones','Data & publications'));
    const actions=el(root,'div','ge-actions');
    button(actions,t('Imatge, vídeo i PDF','Imagen, vídeo y PDF','Image, video & PDF'),async()=>{
      await open('imatges',true);
      if(active?.key==='imatges')active.root.querySelector('[aria-haspopup="dialog"]')?.click();
    });
    const selection=el(root,'div','ge-actions');
    const history=el(root,'div','ge-actions');
    button(selection,t('Inventari','Inventario','Inventory')+' · CSV',()=>document.getElementById('download').click());
    const total=link(selection,'','#opcc');
    button(history,t('Sèrie històrica','Serie histórica','Historical series')+' · CSV',()=>document.getElementById('csv').click());
    const scope=link(history,'','#evolucio');
    tools.download(root);
    link(references(root),t('Llicències i atribució','Licencias y atribución','Licences and attribution'),'#fonts-limits');
    const update=()=>{};
    update.resume=()=>{
      total.textContent=document.getElementById('total').textContent+' · '+t('Filtra','Filtra','Filter');
      scope.textContent=document.getElementById('series').selectedOptions[0].textContent+' · '+t('Tria la sèrie','Elige la serie','Select series');
    };
    for(const origin of ['total','chart'])new MutationObserver(update.resume).observe(document.getElementById(origin),{childList:true});
    return update;
  }
  const tools=window.einesGel({...ctx,el,button,link,t,icon,doi,source,missing});
  const assets=new Map();
  function load(key){
    if(assets.has(key))return assets.get(key);
    const asset='gel-'+key;
    const js=el(document.head,'script'),css=el(document.head,'link');
    css.rel='stylesheet';
    const pending=Promise.all([js,css].map(n=>new Promise((resolve,reject)=>{
      n.onload=resolve;n.onerror=reject;
    }))).catch(err=>{js.remove();css.remove();assets.delete(key);throw err});
    const version=({memoria:7,imatges:5,fitxa:3,'1850':3,mapa:1,viatge:2,seccio:1,parella:1,satellit:1})[key]||2;
    css.href=asset+'.css?v='+version;
    js.src=asset+'.js?v='+version;
    assets.set(key,pending);
    return pending;
  }
  // Els fragments antics sense paràmetres continuen funcionant.
  // Una animació pot acabar entre un canvi extern de fragment i el seu hashchange.
  // Només escrivim actualitzacions de fons mentre l'adreça encara és de l'eina activa.
  let restoring=false,ownedHash=location.hash;
  function locationFor(){
    const state=new URLSearchParams(active?.update?.state?.()||{});
    return '#explora-gel/'+(active?.key||defaultTool)+'/'+index+(state.size?'?'+state:'');
  }
  function updateLink(){
    if(!active?.initialized||restoring||(active.key==='canvi'&&(history.state?.mg||document.getElementById('gx-map')?.classList.contains('mapa-gran'))))return;
    const hash=locationFor();
    if(hash!==location.hash)history.replaceState(null,'',location.pathname+location.search+hash);
    ownedHash=location.hash;
    document.querySelectorAll('.idiomes a').forEach(a=>a.hash=location.hash);
  }
  function changed(){
    if(!restoring&&location.hash===ownedHash&&location.hash.startsWith('#explora-gel/')) updateLink();
  }
  new MutationObserver(()=>{star.hidden=sitePicker.hidden}).observe(sitePicker,{attributes:true,attributeFilter:['hidden']});
  const share=tools.share(head,()=>{updateLink();return location.href},true);
  function go(key,i=index,state={}){
    const params=new URLSearchParams(state);
    restoring=true;
    if(sites[i])ctx.select(i);
    open(key,true,params);
    shell.scrollIntoView({block:'start'});
  }
  function profile(i){
    const r=ctx.items.find(row=>row[9]===i);
    if(r)go('fitxa',i,{id:r[0]});
  }
  function apply(sel,v){
    if(v===null||![...sel.options].some(o=>o.value===v&&!o.disabled))return;
    sel.value=v;
  }
  const east=(db,sets)=>sets.map((ids,i)=>i===3?ids.filter(k=>db[k][0]==='Maladeta E'):ids);
  const first=east(glaciers,groups);
  const shared={...ctx,t,el,link,button,icon,tools,source,doi,article,periodNote,missing,load,go,name,first,groups:first,second:east(rgi,second),sectors};
  async function open(key,manual=false,params=null){
    const sec=sections.get(key);
    if(!sec)return;
    const current=++token;
    restoring=true;
    share.querySelector('button').disabled=true;
    if(active!==sec)active?.update?.pause?.();
    active=sec;
    sec.group.last=key;
    for(const g of menus){
      g.main.setAttribute('aria-pressed',String(g===sec.group));
      g.menu.hidden=g!==sec.group||!g.menu.childElementCount;
    }
    for(const entry of sections.values()){
      entry.root.hidden=sec!==entry;
      entry.b.setAttribute('aria-pressed',String(sec===entry));
    }
    sitePicker.value=index;
    sitePicker.hidden=!['mapa','canvi','relleu','imatges','memoria','viatge','seccio','satellit'].includes(key);
    star.hidden=sitePicker.hidden;
    try {
      if(!sec.initialized){
        if(sec.module||key==='ranquing'){
          sec.root.textContent=t('Carregant…','Cargando…','Loading…');
          await Promise.all([load(key==='ranquing'?'compara':key),
            ...(['viatge','mapa','parella','imatges'].includes(key)?[load('memoria')]:[]),...(key==='viatge'?[load('1850')]:[])]);
          if(current!==token)return;
        }
        sec.root.replaceChildren();
        const init=sec.module?window[sec.module]:{canvi:change,ranquing:ranking,clima:climate,baixades:downloads}[key];
        const config={...shared,root:sec.root,index,params,select:key==='compara'||key==='ranquing'?profile:ctx.select,changed:()=>{if(sec===active)changed()}};
        sec.update=init(config)||(()=>{});
        if(['imatges','relleu'].includes(key))otherSources(key,sec.root);
        sec.initialized=true;
        sec.index=index;
      }else if(sec.index!==index){
        sec.index=index;
        sec.update(index);
      }
      sec.update?.resume?.();
      if(params)await sec.update.restore?.(params);
      if(current!==token)return;
      restoring=false;
      share.querySelector('button').disabled=false;
      if(manual)updateLink();
    }catch(error){
      if(current!==token)return;
      restoring=false;
      sec.initialized=false;
      console.warn('Glaceres',key,error);
      sec.root.replaceChildren();
      button(sec.root,t('Torna-ho a provar','Volver a intentar','Try again'),()=>open(key,true,params));
    }
  }
  let mapShortcut;
  window.gelCanviSector=i=>{
    index=+i;
    favorite();save('sector',index);
    sitePicker.value=index;
    if(mapShortcut)mapShortcut.hash='explora-gel/mapa/'+index;
    if(active?.initialized&&active.index!==index){
      active.index=index;
      active.update(index);
    }
    changed();
  };
  shell.addEventListener('change',e=>{
    if(active?.root.contains(e.target)||e.target===sitePicker)updateLink();
  });
  shell.addEventListener('click',e=>{
    if(e.composedPath().includes(active?.root)&&e.target.closest('button'))changed();
  });
  function fromHash(){
    ownedHash=location.hash;
    const [address,query]=location.hash.split('?');
    const [anchor,key,value]=address.split('/');
    if(anchor!=='#explora-gel')return false;
    const params=new URLSearchParams(query);
    const row=key==='fitxa'?ctx.items.find(r=>r[0]===+params.get('id')):null;
    const caseIndex=key==='memoria'?({ossoue:2,maladeta:3})[params.get('h')]:null;
    const selected=Number.isInteger(caseIndex)?caseIndex:row?.[9]??(value && /^\d+$/.test(value) && sites[+value]?+value:index);
    go(sections.has(key)?key:defaultTool,selected,params);
    return true;
  }
  window.gelFitxaBoto=(container,r)=>{
    button(container,t('Fitxa completa','Ficha completa','Full profile'),()=>go('fitxa',r[9]??index,{id:r[0]}),'gx-btn ge-record');
  };
  const cur=document.querySelector('#results [aria-pressed="true"]');
  if(cur)window.gelFitxaBoto(document.getElementById('card'),ctx.items.find(r=>r[0]===+cur.value));
  const optionsBar=el(document.querySelector('#gel .g-fitxa'),'div','ge-actions ge-record-actions');
  button(optionsBar,t('Fitxa completa','Ficha completa','Full profile'),()=>profile(index));
  tools.share(optionsBar,()=>{ctx.saveComparison();return location.href});
  window.gelComparteixAtles=tools.atlas;
  const atlas=document.getElementById('atlas');
  tools.download(atlas);
  atlas.querySelector('h3')?.before(atlas.querySelector('.ge-download'));
  const shortcuts=document.querySelector('#intro .g-fila');
  if(shortcuts){
    const inventory=shortcuts.querySelector('.g-action');
    const source=shortcuts.querySelector('a[href^="https"]');
    const jump=link(shortcuts,t('Mapa i 3D','Mapa y 3D','Map & 3D'),'#explora-gel/mapa/'+index);
    mapShortcut=jump;
    jump.className='gx-jump';
    icon(jump,'M3 5 9 3 15 5 21 3V19L15 21 9 19 3 21Z M9 3V19M15 5V21');
    if(inventory){
      inventory.href=location.pathname+location.search+'#opcc';
      inventory.textContent=t('Inventari','Inventario','Inventory');
      icon(inventory,'M4 5H20V19H4Z M4 10H20M4 14.5H20 M10 5V19');
    }
    if(source)icon(source,'M5 19 19 5 M6 5H19V18');
    jump.onclick=e=>{e.preventDefault();open('mapa',true);shell.scrollIntoView({block:'start'})};
    shortcuts.prepend(jump);
    const detail=link(shortcuts,t('Fitxa','Ficha','Profile'),'#explora-gel/fitxa/0');
    detail.onclick=e=>{e.preventDefault();profile(index)};
    const compare=link(shortcuts,t('Compara','Compara','Compare'),'#explora-gel/compara/0');
    compare.onclick=e=>{e.preventDefault();go('compara',index,{ca:index,cb:index===0?2:0,cp:sectors[index][2023]?0:2})};
    for(const a of [detail,compare]){
      a.className='ge-jump';
      icon(a,a===detail?'M4 3H20V21H4Z M8 8H16 M8 12H16 M8 16H13':'M3 5H10V19H3Z M14 5H21V19H14Z');
    }
  }
  shell.hidden=false;
  window.addEventListener('hashchange',fromHash);
  if(!location.hash){
    const last=read('sector');
    if(Number.isInteger(last)&&sites[last])ctx.select(last);
  }else if(/^#(?:gel-|explora-gel\/|ag-)/.test(location.hash))save('sector',index);
  if(!fromHash()){
    if('IntersectionObserver' in window){
      const io=new IntersectionObserver(entries=>{
        if(!entries.some(e=>e.isIntersecting))return;
        io.disconnect();
        if(!active)open(defaultTool);
      },{rootMargin:'500px'});
      io.observe(shell);
    }else open(defaultTool);
  }

  function change({root,index:start}){
    let idx=start, layer, pair=0, previousPair=0, stages=false, measuring=false, marks=[], rings, currentBounds;
    const top=el(root,'div','gx-subhead');
    const heading=el(top,'h3');
    const period=select(top,t('Període del mapa','Periodo del mapa','Map period'),options,v=>{pair=+v;stages=false;render()});
    const gap=el(root,'p','ge-caution',missing);
    gap.setAttribute('role','status');
    const wrap=el(root,'div','gx-layout');
    const box=el(wrap,'div','gel-atles gx-box');
    const canvas=el(box,'div','gx-map');
    canvas.id='gx-map';
    canvas.setAttribute('role','region');
    const {map}=window.fonsGel({box,root:canvas,add:el,button,t});
    const actions=box.querySelector('.ga-bases');
    const centerButton=button(actions,t('Centra','Centrar','Recenter'),()=>center());
    const measure=button(actions,t('Mesura','Medir','Measure'),()=>startMeasure(!measuring));
    for(const [b,path] of [[centerButton,'M12 2V6 M12 18V22 M2 12H6 M18 12H22 M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12 M14 12A2 2 0 1 1 10 12A2 2 0 1 1 14 12'],[measure,'M2 15 15 2 22 9 9 22Z M6 11 9 14 M9 8 11 10 M12 5 15 8']]){
      b.title=b.textContent;
      b.setAttribute('aria-label',b.title);
      b.replaceChildren();
      el(b,'span','',b.title);
      icon(b,path);
    }
    const guide=el(box,'div','gx-guide');
    const msg=el(guide,'span');
    msg.id='gx-instruction';
    msg.setAttribute('role','status');
    const clear=button(guide,t('Esborra','Borrar','Clear'),()=>startMeasure(true));
    canvas.before(guide);
    const side=el(wrap,'div','gx-meta');
    const totals=el(side,'div','gx-area');
    totals.setAttribute('aria-live','polite');
    totals.setAttribute('aria-atomic','true');
    const legend=el(box,'div','gx-legend');
    canvas.after(legend);
    const actionsMore=el(side,'div','gx-extras');
    const next=key=>{open(key,true);shell.scrollIntoView({block:'start'})};
    icon(button(actionsMore,t('Veure en 3D','Ver en 3D','View in 3D'),()=>next('relleu')),'M2 19 9 5 14 14 17 9 23 19Z M6 11 9 13 11 10');
    icon(button(actionsMore,t('Animació i story','Animación e historia','Play & share'),()=>next('imatges')),'M4 5 Q4 3 6 3H18Q20 3 20 5V19Q20 21 18 21H6Q4 21 4 19Z M10 8 16 12 10 16Z');
    const notice=el(side,'p','gx-note');
    notice.id='gx-how';
    const methods=el(root,'details','gx-method');
    el(methods,'summary','',t('Com es calcula el canvi?','¿Cómo se calcula el cambio?','How is change calculated?'));
    el(methods,'p','',periodNote);
    el(methods,'p','',t('La diferència neta es calcula a partir de les superfícies publicades. El mapa superposa els polígons. La zona que només apareix al darrer inventari pot deure’s a la delimitació o a la neu estacional.',
      'La diferencia neta se calcula a partir de las superficies publicadas. El mapa superpone los polígonos. La zona que solo aparece en el último inventario puede deberse a la delimitación o a la nieve estacional.',
      'Net change uses published areas. The map overlays polygons. Areas unique to the later survey may reflect mapping differences or seasonal snow.'));
    const credit=references(root);
    const drawing=L.layerGroup().addTo(map);
    const analysis=window.gelAnalisi?.({...shared,root,box,canvas,map,legend,methods,stars,periods,
      toggleStages:()=>{
        if(!stages)previousPair=pair;
        stages=!stages;pair=stages?0:previousPair;
        render(true);changed();
      },
      stopMeasure:()=>startMeasure(false)});

    function center(){
      if(currentBounds)map.fitBounds(currentBounds,{padding:[35,37],maxZoom:17,animate:false});
    }
    function instruction(){
      const [a,b]=periods[pair];
      clear.hidden=marks.length===0;
      if(marks.length<2){
        const year=marks.length?b:a;
        msg.textContent=t('Toca el límit del ','Toca el límite de ','Tap the outline for ')+year+(marks.length?t(' (blau).',' (azul).',' (blue).'):t(' (groc).',' (amarillo).',' (yellow).'));
        return;
      }
      const distance=map.distance(...marks);
      const n=fmt(Math.round(distance));
      msg.textContent=t('Distància entre límits','Distancia entre límites','Outline separation')+' · '+n+'\u00a0m';
      msg.textContent+=' ('+fmt(Math.round(distance/(b-a)*10)/10)+t(' m/any equivalents',' m/año equivalentes',' equivalent m/year')+')';
    }
    function startMeasure(on){
      if(on)analysis?.clear();
      marks=[];drawing.clearLayers();measuring=on;
      canvas.classList.toggle('gx-pick',on);
      measure.setAttribute('aria-pressed',String(on));
      canvas.setAttribute('aria-describedby',on?'gx-instruction':'gx-how');
      guide.hidden=!on;
      instruction();
    }
    function pick(ll){
      if(!measuring)return;
      if(marks.length===2) startMeasure(true);
      const zoom=map.getZoom();
      const p=map.project(ll,zoom);
      let nearest,dist=Infinity;
      for(const ring of rings[marks.length]){
        let a=map.project(ring[ring.length-1],zoom);
        for(const v of ring){
          const b=map.project(v,zoom);
          const q=L.LineUtil.closestPointOnSegment(p,a,b);
          const delta=p.distanceTo(q);
          if(delta<dist){dist=delta;nearest=q}
          a=b;
        }
      }
      if(!nearest||dist>32){instruction();msg.textContent+=' '+t('Apropa’t al traç.','Acércate al trazo.','Move closer to the line.');return}
      const snapped=map.unproject(nearest,zoom);
      marks.push(snapped);
      L.circleMarker(snapped,{interactive:false,radius:6,color:'#031c38',weight:2,fillOpacity:1,fillColor:marks.length===1?'#ffcd44':'#7beeff'}).addTo(drawing);
      if(marks.length===2){
        for(const [color,weight] of [['#052039',5],['#fff',2]])L.polyline(marks,{interactive:false,color,weight}).addTo(drawing);
      }
      instruction();
    }
    map.on('click',e=>measuring?pick(e.latlng):analysis?.query(e.latlng));
    canvas.addEventListener('keydown',e=>{
      if(!measuring){
        if(e.key==='Enter'&&e.target===canvas){e.preventDefault();analysis?.query(map.getCenter())}
        return;
      }
      if(e.key==='Escape')startMeasure(false);
      if(e.key==='Enter'&&e.target===canvas){e.preventDefault();pick(map.getCenter())}
    });
    function render(keepView=false){
      const site=sectors[idx];
      gap.hidden=!!site[2023];
      if(!site[2023]){pair=2;stages=false}
      for(const opt of period.options)opt.disabled=!site[periods[+opt.value][1]];
      period.value=pair;
      const [a,b]=periods[pair], A=site[a], B=site[b];
      outlines(credit,analysis&&site[2023]?[2000,2011,2023]:[a,b]);
      startMeasure(false);
      heading.textContent=idx===3?name(idx):t('On ha canviat el gel?','¿Dónde ha cambiado el hielo?','Where has the ice changed?');
      canvas.setAttribute('aria-label',name(idx)+' · '+a+' – '+b);
      const delta=B.ha-A.ha, pct=100*delta/A.ha;
      const sign=x=>(x<0?'−':x>0?'+':'')+fmt(Math.abs(x));
      totals.replaceChildren();
      el(totals,'div','gx-lite',t('Canvi net de superfície','Cambio neto de superficie','Net area change'));
      el(totals,'strong','',sign(Math.round(pct*10)/10)+'\u00a0%');
      el(totals,'div','gx-ha',sign(delta)+'\u00a0ha');
      const rows=el(totals,'div','gx-summary');
      for(const [y,f] of [[a,A],[b,B]]){
        const row=el(rows,'div');
        el(row,'span','',source[y]+' · '+y);
        el(row,'b','',fmt(f.ha)+'\u00a0ha');
        row.style.setProperty('--extent',100*f.ha/Math.max(A.ha,B.ha)+'%');
      }
      legend.replaceChildren();
      const keys=stages?[
        [t('Als tres inventaris','En los tres inventarios','In all three inventories'),'#3bbaf9'],
        [t('Només el 2000','Solo en 2000','2000 only'),'#ed5a54'],
        [t('Només el 2000 i el 2011','Solo en 2000 y 2011','2000 and 2011 only'),'#ffb74a'],
        [t('Altres combinacions','Otras combinaciones','Other combinations'),'#b592f1']]:[
        [t('Tots dos anys','Ambos años','Both years'),'#3bbaf9'],
        [t('Només el ','Solo en ','Only in ')+a,'#ed5a54'],
        [t('Només el ','Solo en ','Only in ')+b,'#b592f1']];
      for(const [label,color] of keys){
        const row=el(legend,'div');
        el(row,'i').style.background=color;
        el(row,'span','',label);
      }
      notice.textContent=(site[2023]?'':t('Sense contorn del 2023. ','Sin límite de 2023. ','No 2023 outline. '))+t(
        'Per mesurar, marca un punt de cada límit. La distància és horitzontal i aproximada. Només representa el retrocés si compares el mateix front en la direcció del flux.',
        'Para medir, marca un punto de cada límite. La distancia es horizontal y aproximada. Solo indica retroceso si se compara el mismo frente en la dirección del flujo.',
        'Mark one point per outline. The horizontal distance is approximate. It indicates retreat only for the same front along the flow direction.');
      const asLL=f=>f.polys.flat().map(r=>r.map(([x,y])=>L.latLng(y,x)));
      rings=[asLL(A),asLL(B)];
      if(stages)rings.push(asLL(site[2011]));
      currentBounds=L.latLngBounds(rings.flat(2)).pad(.02);
      const proj=p=>L.CRS.EPSG3857.project(p);
      const origin=proj(currentBounds.getNorthWest()),end=proj(currentBounds.getSouthEast());
      const w=end.x-origin.x,h=origin.y-end.y;
      const paths=rings.map(list=>list.map(r=>'M'+r.map(ll=>{
        const p=proj(ll);
        return (p.x-origin.x).toFixed(2)+','+(origin.y-p.y).toFixed(2);
      }).join('L')+'Z').join(''));
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox',[0,0,w,h].join(' '));
      svg.setAttribute('preserveAspectRatio','none');
      // Fins i tot les illes de roca queden excloses gràcies a la regla parell-senar.
      const ids=['a','b','mid'];
      const defs=paths.map((d,i)=>'<path id="gx-'+ids[i]+'" fill-rule="evenodd" clip-rule="evenodd" d="'+d+'"/>').join('');
      // Lila per a combinacions discontínues o absents el 2000. Cap inferència d’avanç.
      const clips='<clipPath id="gx-common"><use href="#gx-a" clip-rule="evenodd"/></clipPath>'+
        (stages?'<clipPath id="gx-midclip"><use href="#gx-mid" clip-rule="evenodd"/></clipPath>':'');
      const fills=stages?
        '<use href="#gx-mid" fill="#b592f1"/><use href="#gx-a" fill="#ed5a54"/>'+
        '<use href="#gx-mid" clip-path="url(#gx-common)" fill="#ffb74a"/><use href="#gx-b" fill="#b592f1"/>'+
        '<g clip-path="url(#gx-midclip)"><use href="#gx-b" clip-path="url(#gx-common)" fill="#3bbaf9"/></g>':
        '<use href="#gx-a" fill="#ed5a54"/><use href="#gx-b" fill="#b592f1"/><use href="#gx-b" clip-path="url(#gx-common)" fill="#3bbaf9"/>';
      svg.innerHTML='<defs>'+defs+clips+'</defs><g opacity=".74">'+fills+'</g>'+
        (stages?'<path d="'+paths[2]+'" fill="none" stroke="#613810" stroke-dasharray="4 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>':'')+
        ['a','b'].map((k,i)=>'<path d="'+paths[i]+'" fill="none" stroke="#061d37" stroke-width="4" vector-effect="non-scaling-stroke"/><path d="'+paths[i]+'" fill="none" stroke="'+(i?'#80efff':'#ffce46')+'" stroke-width="2" vector-effect="non-scaling-stroke"/>').join('');
      if(document.querySelector('base')){
        const local=location.href.split('#')[0];
        for(const ref of svg.querySelectorAll('use'))ref.setAttribute('href',local+ref.getAttribute('href'));
        for(const node of svg.querySelectorAll('[clip-path]'))node.setAttribute('clip-path',node.getAttribute('clip-path').replace('url(#','url('+local+'#'));
      }
      if(layer)layer.remove();
      layer=L.svgOverlay(svg,currentBounds,{interactive:false,attribution:(stages?[a,2011,b]:[a,b]).map(y=>'<a href="https://doi.org/'+doi[y]+'">'+source[y]+'</a>').join(' · ')}).addTo(map);
      if(!keepView)center();
      analysis?.render(idx,pair,stages);
    }
    function update(i){
      if(i!==idx){pair=0;previousPair=0;idx=i}
      render();
    }
    update.resume=()=>{map.invalidateSize({pan:false});analysis?.favorites()};
    update.pause=()=>analysis?.exit();
    update.favorites=()=>analysis?.favorites();
    update.state=()=>({pair,...(stages?{stages:1}:{}),...tools.mapState(map,box)});
    update.restore=p=>{
      const v=p.get('pair');
      const nextPair=['0','1','2'].includes(v)?+v:0;
      const phased=!!(analysis&&sectors[idx][2023]&&nextPair===0&&p.get('stages')==='1');
      if(nextPair!==pair||stages!==phased){pair=nextPair;previousPair=0;stages=phased;render()}
      tools.restoreMap(map,box,p);
    };
    map.on('moveend',()=>{if(active?.key==='canvi')changed()});
    update(start);
    return update;
  }
  function ranking(config){
    const {root}=config;
    // Petits perfils planimètrics, tots orientats al nord. L'escala varia per sector.
    function shape(i,year){
      const rings=sectors[i][year].polys.flat();
      const lat=sites[i][4], ratio=Math.cos(lat*Math.PI/180);
      const xy=rings.map(r=>r.map(([x,y])=>[x*ratio,-y]));
      const pts=xy.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
      const x0=Math.min(...xs),y0=Math.min(...ys);
      const w=Math.max(...xs)-x0,h=Math.max(...ys)-y0,k=20/Math.max(w,h);
      return xy.map(r=>'M'+r.map(([x,y])=>[(12+(x-x0-w/2)*k).toFixed(2),(12+(y-y0-h/2)*k).toFixed(2)].join(',')).join('L')+'Z').join('');
    }
    const silhouettes=new Map();
    const controls=el(root,'div','gx-controls');
    const metric=select(controls,t('Ordena per','Ordenar por','Sort by'),[
      ['area',t('Superfície final','Superficie final','End area')],
      ['ha',t('Pèrdua en hectàrees','Pérdida en hectáreas','Area loss')],
      ['pct',t('Pèrdua percentual','Pérdida porcentual','Relative loss')],
      ['thick',t('Pèrdua de gruix','Pérdida de espesor','Thinning')],
      ['min',t('Cota mínima','Cota mínima','Lowest elevation')],
      ['max',t('Cota màxima','Cota máxima','Highest elevation')]
    ],render);
    const period=select(controls,t('Període del rànquing','Periodo del ranking','Ranking period'),options,render);
    const displayAspect=v=>lang==='en'?v.replace(/O/g,'W'):v;
    const aspect=select(controls,t('Orientació','Orientación','Aspect'),[
      ['',t('Orientació','Orientación','All aspects')],
      ...[...new Set(sectors.map(s=>s.aspect))].sort().map(v=>[v,displayAspect(v)])],render);
    const info=el(root,'p','gx-note');
    const list=el(root,'ol','gx-rank');
    const note=el(root,'p','gx-note');
    const credits=references(root);
    function render(){
      const key=metric.value;
      const isGeo=['min','max','thick'].includes(key);
      period.hidden=isGeo;
      const [a,b]=isGeo?[2020,2023]:periods[+period.value];
      outlines(credits,key==='thick'?[]:key==='area'||isGeo?[b]:[a,b]);
      if(key==='thick'){
        link(credits,'Izagirre et al. (2024) · 2020–2023',article);
        link(credits,t('Contorns','Contornos','Outlines')+' · CryoPyr (2023)','https://doi.org/'+doi[2023]);
        link(credits,'CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
      }
      link(credits,t('Orientació','Orientación','Aspect')+' · Association Moraine (2023, '+t('17 sectors','17 sectores','17 sectors')+')','https://www.asso-moraine.fr/glaciers');
      const unit=key==='pct'?'%':isGeo?'m':'ha';
      const total=[];
      for(const row of sectors){
        if(!row[b] || (aspect.value&&row.aspect!==aspect.value)) continue;
        const x=row[a]?.ha,y=row[b].ha;
        const v=key==='area'?y:key==='ha'?x-y:key==='pct'?(x-y)*100/x:key==='thick'?(row.thickness==null?null:-row.thickness):row[b][key];
        if(Number.isFinite(v))total.push({i:row.i,aspect:row.aspect,v});
      }
      total.sort((l,r)=>key==='min'?l.v-r.v:r.v-l.v);
      const max=Math.max(1,...total.map(s=>s.v));
      const years=key==='thick'?'2020 – 2023':key==='ha'||key==='pct'?source[a]+' '+a+' → '+source[b]+' '+b:source[b]+' '+b;
      info.textContent=years+' · '+total.length+t(' sectors amb dades. Toca un nom per veure el mapa.',' sectores con datos. Toca un nombre para ver el mapa.',' sectors with data. Select a name to open the map.');
      list.replaceChildren();
      if(!total.length)el(list,'li','gx-empty',t('No hi ha dades per a aquesta orientació.','No hay datos para esta orientación.','No data for this aspect.'));
      total.forEach(({i,v,aspect},pos)=>{
        const item=el(list,'li');
        const b=button(item,'',()=>{
          ctx.select(i);
          open('canvi',true);
          const sel=sections.get('canvi').root.querySelector('select');
          if(sel&&!isGeo){sel.value=period.value;sel.onchange()}
          shell.scrollIntoView({block:'start'});
        },'gx-line');
        const year=isGeo?2023:periods[+period.value][1];
        const id=i+'-'+year;
        if(!silhouettes.has(id))silhouettes.set(id,shape(i,year));
        icon(b,silhouettes.get(id));
        el(b,'span','gx-pos',String(pos+1).padStart(2,'0'));
        const body=el(b,'span','gx-name',name(i));
        el(body,'small','',displayAspect(aspect));
        el(b,'b','',fmt(key==='pct'?Math.round(v*10)/10:v)+' '+unit);
        b.classList.toggle('gx-current',i===index);
        const track=el(b,'span','gx-track');
        el(track,'span').style.width=Math.max(0,100*v/max)+'%';
      });
      note.textContent=key==='thick'?t('Pèrdua mitjana de gruix acumulada en tres anys. S’hi inclouen les 12 glaceres amb mesures del període.',
        'Pérdida media de espesor acumulada en tres años. Se incluyen los 12 glaciares con medidas del periodo.',
        'Mean thinning over three years. Only the 12 glaciers with measurements for this period are included.'):periodNote;
    }
    render();
    const groupsRoot=el(root,'div','ge-groups');
    const groups=window.gelGrups({...config,root:groupsRoot});
    function update(i){render();groups(i)}
    update.state=()=>({metric:metric.value,period:period.value,aspect:aspect.value,...groups.state?.()});
    update.restore=p=>{
      apply(metric,p.get('metric'));apply(period,p.get('period'));apply(aspect,p.get('aspect'));
      render();groups.restore?.(p);
    };
    return update;
  }

  function climate({root}){
    const intro=el(root,'div','gx-subhead');
    el(intro,'h3','',t('Tres estius de fusió','Tres veranos de fusión','Three melt seasons'));
    const controls=el(root,'div','gx-seasons');
    const board=el(root,'div','gx-climate');
    const glacier=el(board,'div','gx-glacier');
    const snow=el(board,'div','gx-snow');
    const sourceRow=references(root);
    link(sourceRow,'Izagirre et al. (2024) · '+t('pàg. 9 i fig. 5','pág. 9 y fig. 5','p. 9 and Fig. 5'),article);
    link(sourceRow,'MODIS · VIIRS · ERA5-Land',t('clima.html','es/clima.html','en/clima.html'));
    const zone=el(root,'div','gx-zone');
    const result=el(root,'div','gx-meteo');
    const help=el(root,'p','gx-note',t('Els dies de neu són la mitjana per punt d’octubre a juliol. La temperatura d’hivern és la mitjana de desembre a febrer per sobre dels 1.000\u00a0m. La data de fusió indica quan la reserva d’aigua de la neu baixa per primer cop del 10\u00a0% del màxim. Són dades regionals del Pirineu català. No mesuren la neu damunt de cada glacera.',
      'Los días de nieve son el promedio por punto de octubre a julio. La temperatura de invierno es la media de diciembre a febrero por encima de 1.000\u00a0m. La fecha de fusión indica cuándo la reserva de agua de la nieve baja por primera vez del 10\u00a0% del máximo. Son datos regionales del Pirineo catalán. No miden la nieve sobre cada glaciar.',
      'Snow days are averaged per location from October to July. Winter temperature is the December to February mean above 1,000\u00a0m. The melt date is the first day snow water storage drops below 10% of its peak. Regional figures for the Catalan Pyrenees do not measure snow on individual glaciers.'));
    const series=[
      [-.91,t('Estiu dins la mitjana','Verano en la media','An average summer'),
        t('A l’abril ja hi havia poca aigua emmagatzemada a la neu. La temperatura i la precipitació d’estiu van quedar a prop de la mitjana.',
          'En abril ya había poca agua almacenada en la nieve. La temperatura y la precipitación de verano se mantuvieron cerca de la media.',
          'Snow water storage was already low in April. Summer temperature and precipitation were close to average.')],
      [-3.42,t('Quatre mesos seguits de calor','Cuatro meses seguidos de calor','Four consecutive warm months'),
        t('Les reserves d’aigua de la neu eren normals a l’abril. Al maig i al juliol, la temperatura va superar la mitjana en més de 3\u00a0°C.',
          'El agua acumulada en la nieve era normal en abril. En mayo y julio, la temperatura superó la media en más de 3\u00a0°C.',
          'Snow water storage was near normal in April. May and July were both more than 3\u00a0°C warmer than average.')],
      [-3.07,t('Poca neu a la primavera','Poca nieve en primavera','Little spring snow'),
        t('La poca neu de l’abril va deixar el gel exposat abans. La calor va continuar al setembre, amb una anomalia de +2,64\u00a0°C.',
          'La escasa nieve de abril dejó el hielo expuesto antes. El calor continuó en septiembre, con una anomalía de +2,64\u00a0°C.',
          'Low snow cover in April exposed ice earlier. Warm conditions persisted into September, 2.64\u00a0°C above average.')]
    ];
    let current=2,summary,region,pendingZone=null;
    const buttons=series.map((_,i)=>button(controls,(2020+i)+'–'+(21+i),()=>{current=i;draw()}));
    function describe(){
      if(!summary)return;
      const series=summary.indicadors[2020+current]?.[region.value];
      result.replaceChildren();
      if(!series?.complet){result.textContent=t('Sense sèrie completa.','Sin serie completa.','No complete series.');return}
      const melt=series.fi_neu_swe?new Date(series.fi_neu_swe+'T12:00:00Z').toLocaleDateString(lang,{day:'numeric',month:'short',timeZone:'UTC'}):'—';
      const metrics=[
        [t('Dies de neu','Días de nieve','Snow days'),series.dies_neu,''],
        [t('Temperatura d’hivern','Temperatura de invierno','Winter temperature'),series.t_hivern,' °C'],
        [t('Màxim nevat','Máximo nevado','Peak snow cover'),series.sup_max_km2,' km²'],
        [t('90\u00a0% de l’aigua fosa','90\u00a0% del agua fundida','90% melt threshold'),melt,'']
      ];
      const symbols=['M12 2V22 M8 5L12 8L16 5 M8 19L12 16L16 19 M3 7L21 17 M3 17L21 7 M3 11L7 9L7 5 M17 19V15L21 13 M3 13L7 15V19 M17 5V9L21 11',
        'M9 14V5A3 3 0 0 1 15 5V14A5 5 0 1 1 9 14 M12 9V18 M18 7H21 M18 11H20',
        'M2 19 9 5 14 14 17 9 23 19Z M6 11 9 13 11 10','M12 2Q5 11 5 15A7 7 0 0 0 19 15Q19 11 12 2Z M9 15Q9 18 12 18'];
      for(const [id,[label,value,unit]] of metrics.entries()){
        const div=el(result,'div');
        icon(div,symbols[id]);
        el(div,'span','',label);
        el(div,'b','',value==null?'—':typeof value==='number'?fmt(value)+unit:value);
      }
    }
    function draw(){
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===current)));
      const [num,title,detail]=series[current];
      snow.replaceChildren();glacier.replaceChildren();
      el(glacier,'span','',t('Canvi mitjà de gruix','Cambio medio de espesor','Mean thickness change'));
      el(glacier,'strong','','−'+fmt(-num)+'\u00a0m');
      el(glacier,'small','',current===2?t('13 masses de gel · mitjana ponderada per superfície','13 masas de hielo · media ponderada por superficie','13 ice bodies · area-weighted mean'):t('3 glaceres · Aneto, Mont Perdut i Infiernos','3 glaciares · Aneto, Monte Perdido e Infiernos','3 glaciers · Aneto, Monte Perdido and Infiernos'));
      el(snow,'h4','',title);
      el(snow,'p','',detail);
      el(snow,'small','',t('Pirineu · Referència climàtica 1991–2020. La mostra canvia el 2022–23.','Pirineo · Referencia climática 1991–2020. La muestra cambia en 2022–23.','Pyrenees · Climate reference 1991–2020. The sample changes in 2022–23.'));
      describe();
    }
    draw();
    el(zone,'h4','',t('La mateixa temporada al Pirineu català','La misma temporada en el Pirineo catalán','The same season in the Catalan Pyrenees'));
    fetch('dades/clima/resum.json').then(r=>r.ok?r.json():Promise.reject()).then(json=>{
      summary=json;
      region=select(zone,t('Zona de neu','Zona de nieve','Snow region'),summary.zones.map((name,i)=>[name,i?name:t('Tot el Pirineu català','Todo el Pirineo catalán','Catalan Pyrenees')]),describe);
      apply(region,pendingZone);
      describe();
    }).catch(()=>{help.hidden=true;result.textContent=t('Dades regionals no disponibles.','Datos regionales no disponibles.','Regional data unavailable.')});
    const update=()=>{};
    update.state=()=>({season:current,zone:region?.value||pendingZone||''});
    update.restore=p=>{
      if(['0','1','2'].includes(p.get('season')))current=+p.get('season');
      pendingZone=p.get('zone');
      if(region)apply(region,pendingZone);
      draw();
    };
    return update;
  }
};
