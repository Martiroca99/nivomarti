/* Eines exclusives de Glaceres. Les descàrregues llegeixen còpies de les geometries publicades. */
window.einesGel = function(ctx){
  'use strict';
  const {t,el,link,button,icon,sites,cryo,rgi,second,doi,source}=ctx;
  function share(root,read,short=false){
    const wrapper=el(root,'div','ge-share');
    const label=t('Comparteix aquesta vista','Comparte esta vista','Share this view');
    const status=el(wrapper,'span','ge-result');
    status.setAttribute('role','status');
    const manual=el(wrapper,'input','ge-copy');
    manual.readOnly=true;
    manual.hidden=true;
    manual.setAttribute('aria-label',label);
    let timer;
    function flash(text){
      status.textContent=text;
      clearTimeout(timer);
      timer=setTimeout(()=>{status.textContent=''},2600);
    }
    const b=button(wrapper,short?'':label,async()=>{
      const url=read();
      manual.hidden=true;
      try{
        if(navigator.share){await navigator.share({title:document.title,url});return}
      }catch(e){if(e.name==='AbortError')return}
      try{
        await navigator.clipboard.writeText(url);
        flash(t('Enllaç copiat','Enlace copiado','Link copied'));
      }catch{
        manual.hidden=false;
        manual.value=url;
        manual.focus(); manual.select();
      }
    });
    b.title=label;
    b.setAttribute('aria-label',label);
    icon(b,'M9 10 16 6 M9 14 16 18 M9 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0');
    return wrapper;
  }
  function mapState(map,box){
    if(!map?.getZoom())return {};
    const c=map.getCenter();
    return {lat:c.lat.toFixed(6),lon:c.lng.toFixed(6),z:map.getZoom(),base:box.querySelector('.ga-switch button')?.getAttribute('aria-pressed')==='false'?'m':'o'};
  }
  function restoreMap(map,box,p){
    if(!map)return;
    const lat=+p.get('lat'), lon=Number(p.get('lon')), z=+p.get('z');
    if(p.has('lon')&&lat>41&&lat<44&&lon>=-3&&lon<=5&&z>=5&&z<=20)map.setView([lat,lon],z,{animate:false});
    if(['m','o'].includes(p.get('base'))){
      const b=box.querySelectorAll('.ga-switch button')[p.get('base')==='m'?1:0];
      if(b?.getAttribute('aria-pressed')==='false')b.click();
    }
  }
  // RFC 7946: exterior antihorari, forats horaris. No invertir mai els anells de l'atles.
  function wind(ring,hole){
    const signed=ring.slice(1).reduce((s,[x,y],i)=>s+ring[i][0]*y-x*ring[i][1],0);
    return (signed<0)===!!hole ? ring : ring.slice().reverse();
  }
  const license='https://creativecommons.org/licenses/by/4.0/';
  const rights={2011:'RGI Consortium (2017). Randolph Glacier Inventory 6.0 (region 11). NSIDC.',2023:'Glacier outlines 2023: Izagirre et al. (2024), CryoPyr/IPE-CSIC, CC BY 4.0'};
  function features(year,sector){
    const result=[];
    function append(id,name,i,ha,polys,alt={}){
      const properties={name,sector:i===null?null:sites[i][0],year,area_ha:+ha.toFixed(6),...alt,
        inventory:source[year],source:'https://doi.org/'+doi[year],attribution:rights[year],license,
        processing:'La neu en xifres · '+(year===2023?'Reprojected to WGS 84, simplified at 0.35\u00a0m.':'Pyrenean subset, reprojected to WGS 84.')+' Published areas, not measured on display geometry.'};
      result.push({type:'Feature',id:year+'-'+id,properties,geometry:{type:'MultiPolygon',coordinates:polys.map(poly=>poly.map(wind))}});
    }
    if(year===2023){
      cryo.forEach((f,i)=>{
        if(f&&(sector===null||i===sector))append(i,f[0],i,f[1],f[4],{min_m:f[2],max_m:f[3]});
      });
    }else if(year===2011){
      rgi.forEach(([name,km2,poly],j)=>{
        const i=second.findIndex(ids=>ids.includes(j));
        if(sector===3&&name!=='Maladeta E')return;
        if(sector===null||sector===i)append(j,name,i<0?null:i,km2*100,[poly]);
      });
    }
    return result;
  }
  function download(root,sector=null){
    const d=el(root,'details','gx-method ge-download');
    el(d,'summary','',t('Descarrega els perímetres','Descarga los perímetros','Download outlines')+' · GeoJSON');
    el(d,'p','gx-note',t('Coordenades WGS 84. Cada element conserva la superfície publicada, l’autoria, la font i la llicència. Els contorns del visor estan adaptats per a la web.',
      'Coordenadas WGS 84. Cada elemento conserva la superficie publicada, la autoría, la fuente y la licencia. Los contornos del visor están adaptados para la web.',
      'WGS 84 coordinates. Each feature includes the published area, attribution, source and licence. These outlines are adapted for the web.'));
    if(sector===null)el(d,'p','gx-note',t(
      'CryoPyr publica 143,2 ± 1,8\u00a0ha en total. La suma de les superfícies individuals arrodonides dona 143,3\u00a0ha.',
      'CryoPyr publica 143,2 ± 1,8\u00a0ha en total. Las superficies individuales redondeadas suman 143,3\u00a0ha.',
      'CryoPyr reports 143.2 ± 1.8\u00a0ha in total. The rounded individual areas add up to 143.3\u00a0ha.'));
    const panel=el(d,'div','ge-actions');
    const status=el(d,'div','gx-note');status.setAttribute('role','status');
    for(const y of [2011,2023]){
      if(y===2023&&sector!==null&&!cryo[sector])continue;
      const title=source[y]+' · '+y;
      const b=button(panel,title,()=>{
        const rows=features(y,sector);
        if(!rows.length)return;
        const collection={type:'FeatureCollection',name:title,features:rows};
        const url=URL.createObjectURL(new Blob([JSON.stringify(collection)],{type:'application/geo+json'}));
        const a=document.createElement('a');
        a.download='pirineu-'+(sector===null?'':sites[sector][0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'-')+y+'.geojson';
        a.href=url;
        d.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        status.textContent=title+' · '+rows.length+t(' elements',' elementos',' features');
      });
      icon(b,'M12 3V16 M7 11 12 16 17 11 M4 17V21H20V17');
    }
    const notes=el(d,'div','gx-links g-fonts');
    link(notes,'RGI Consortium (2017)','https://doi.org/'+doi[2011]);
    if(sector===null||cryo[sector])link(notes,'Izagirre et al. (2024) · CryoPyr','https://doi.org/'+doi[2023]);
    link(notes,'CC BY 4.0',license);
    link(notes,t('GLIMS 2000 · dades originals','GLIMS 2000 · datos originales','GLIMS 2000 · original data'),'https://doi.org/'+doi[2000]);
  }
  function atlas({map,box,select}){
    const choices=[...box.querySelectorAll('.ga-foot button[aria-pressed]')];
    const warning=el(box,'p','ge-caution',ctx.missing);
    const bar=el(box,'div','ge-actions ge-atlas-bar');
    const sync=()=>{warning.hidden=select.value===''||!!cryo[+select.value]||choices[2]?.getAttribute('aria-pressed')!=='true'};
    select.addEventListener('change',sync);
    box.addEventListener('click',sync);
    sync();
    share(bar,()=>{
      const layers=choices.map(b=>b.getAttribute('aria-pressed')==='true'?1:0).join('');
      const p=new URLSearchParams({sector:select.value,layers,...mapState(map,box)});
      const url=new URL(location.href);
      url.hash='atlas?'+p;
      return url.href;
    });
    function restore(){
      if(!location.hash.startsWith('#atlas?'))return;
      const p=new URLSearchParams(location.hash.slice(7));
      const sector=p.get('sector');
      if([...select.options].some(o=>o.value===sector)){
        select.value=sector;select.onchange();
      }
      const layers=p.get('layers');
      if(/^[01]{4}$/.test(layers)){
        choices.forEach((b,i)=>{if((b.getAttribute('aria-pressed')==='true')!==(layers[i]==='1'))b.click()});
      }
      restoreMap(map,box,p);sync();
      document.getElementById('atlas').scrollIntoView({block:'start',behavior:'instant'});
    }
    window.addEventListener('hashchange',restore);
    restore();
  }
  return {share,mapState,restoreMap,download,atlas};
};
