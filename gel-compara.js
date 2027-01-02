/* Comparació dels mateixos sectors i anys que al mapa de canvis. */
(() => {
  'use strict';
  const periods=[[2000,2023],[2011,2023],[2000,2011]];
  const years=[2000,2011,2023];
  const refs={
    2000:['GLIMS (2000)','10.7265/N5V98602'],
    2011:['RGI 6.0 (2011)','10.7265/N5-RGI-60'],
    2023:['CryoPyr (2023)','10.5281/zenodo.24463239']
  };
  function add(parent,tag,cls,label){
    const elem=document.createElement(tag);
    if(cls)elem.className=cls;
    if(label!=null)elem.textContent=label;
    parent.append(elem);
    return elem;
  }
  function options(sel,list,value){
    sel.replaceChildren(...list.map(([key,label])=>new Option(label,key)));
    if(list.some(([key])=>String(key)===String(value)))sel.value=value;
  }
  function choice(parent,key,label,list,value){
    const wrap=add(parent,'label','gc-field');
    add(wrap,'span','',label);
    const sel=add(wrap,'select','gc-'+key);
    sel.setAttribute('aria-label',label);
    options(sel,list,value);
    return sel;
  }
  const periodOptions=periods.map(([a,b],i)=>[i,a+' – '+b]);
  function bar(parent,width,cls=''){
    const track=add(parent,'span','gc-rail '+cls);
    track.setAttribute('aria-hidden','true');
    add(track,'span').style.width=Math.max(0,Math.min(100,width))+'%';
  }
  function query(params,key,sel){
    const val=params.get(key);
    if(Array.from(sel.options).some(opt=>opt.value===val))sel.value=val;
  }
  function shared({t,sites,sectors,massNames,items,select}){
    const format=new Intl.NumberFormat(t('ca-ES','es-ES','en-GB'),{maximumFractionDigits:2,useGrouping:'always'});
    const fmt=format.format;
    const ha=n=>fmt(n)+' ha';
    const pct=n=>fmt(Math.round(n*10)/10)+' %';
    const signed=(n,f)=> (n<0?'−':n>0?'+':'')+f(Math.abs(n));
    const name=i=>+i===3?t('Maladeta oriental','Maladeta oriental','Eastern Maladeta'):sites[i][0];
    const aspect=s=>t(s.aspect,s.aspect,s.aspect.replace(/O/g,'W'));
    const mass=s=>massNames[items.find(r=>r[9]===s.i)?.[2]]||'—';
    const names=sectors.map(s=>[s.i,name(s.i)]).sort((a,b)=>a[1].localeCompare(b[1]));
    function profile(parent,i,label){
      const btn=add(parent,'button','gc-link',label);
      btn.type='button';
      btn.setAttribute('aria-label',t('Obre la fitxa de ','Abrir ficha de ','View profile for ')+name(i));
      const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');
      arrow.setAttribute('viewBox','0 0 16 16');
      arrow.setAttribute('aria-hidden','true');
      const path=document.createElementNS(arrow.namespaceURI,'path');
      path.setAttribute('d','M2 8h12M9 3l5 5-5 5');
      arrow.append(path);
      btn.append(arrow);
      btn.onclick=()=>select(i);
      return btn;
    }
    function sources(parent,dates,group=''){
      const credits=add(parent,'div','gx-links g-fonts');
      function link(label,url){add(credits,'a','',label).href=url;}
      link(t('Fonts','Fuentes','Sources'),location.pathname+location.search+'#fonts');
      dates.forEach(y=>link(refs[y][0],'https://doi.org/'+refs[y][1]));
      if(dates.includes(2023)){
        link('Izagirre et al. (2024) · IPE-CSIC','https://doi.org/10.1007/s10113-024-02333-1');
        link('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/');
      }
      if(!group||group==='m')link('Jordi Camins · OPCC','https://criosfera.opcc-ctp.org/ca/origen-de-les-dades/');
      if(!group||group==='o')link('Moraine (17 '+t('sectors','sectores','sectors')+')','https://www.asso-moraine.fr/glaciers');
    }
    return {t,fmt,ha,pct,signed,name,aspect,mass,names,profile,sources};
  }

  // Projecció local aproximada en metres. Cada parell de contorns conserva
  // la seva posició relativa, amb una única escala per a les dues glaceres.
  function shapes(pair,sites,a,b){
    const frames=pair.map(s=>{
      const lat=sites[s.i][4],lon=sites[s.i][5],ratio=Math.cos(lat*Math.PI/180);
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      const paths=[a,b].map(y=>s[y].polys.flat().map(ring=>ring.map(([x,y])=>{
        const u=(x-lon)*111195*ratio,v=(lat-y)*111195;
        left=Math.min(left,u);right=Math.max(right,u);
        top=Math.min(top,v);bottom=Math.max(bottom,v);
        return [u,v];
      })));
      return {paths,width:right-left,height:bottom-top,cx:(left+right)/2,cy:(top+bottom)/2};
    });
    const k=Math.min(...frames.map(f=>Math.min(176/f.width,116/f.height)));
    const distance=[1000,500,200,100,50,20,10].find(d=>d*k<=68)||10;
    const ns='http://www.w3.org/2000/svg';
    return frames.map(f=>{
      const svg=document.createElementNS(ns,'svg');
      svg.setAttribute('viewBox','0 0 200 156');
      svg.setAttribute('aria-hidden','true');
      function draw(type,props,text){
        const e=document.createElementNS(ns,type);
        for(const [key,val] of Object.entries(props))e.setAttribute(key,val);
        if(text)e.textContent=text;
        svg.append(e);
      }
      f.paths.forEach((polys,i)=>{
        const d=polys.map(r=>'M'+r.map(([x,y])=>[(100+(x-f.cx)*k).toFixed(2),(65+(y-f.cy)*k).toFixed(2)].join(',')).join('L')+'Z').join('');
        draw('path',{d,'fill-rule':'evenodd',class:i?'gc-new':'gc-old'});
      });
      const w=distance*k;
      draw('path',{d:'M8 140v4h'+w+'v-4',stroke:'#c2d9ec',fill:'none','stroke-width':1.4});
      draw('text',{x:14+w,y:148,fill:'#c2d9ec','font-size':14},distance+'\u00a0m');
      return svg;
    });
  }

  window.gelCompara=function(ctx){
    const {root,sites,sectors,index}=ctx;
    const {t,fmt,ha,pct,signed,name,aspect,mass,names,profile,sources}=shared(ctx);
    const panel=add(root,'div','gc-compare');
    const head=add(panel,'div','gx-subhead');
    add(head,'h3','',t('Compara dues glaceres','Compara dos glaciares','Compare two glaciers'));
    const fields=add(panel,'div','gc-fields');
    const first=choice(fields,'first',t('Glacera A','Glaciar A','Glacier A'),names,index);
    const second=choice(fields,'second',t('Glacera B','Glaciar B','Glacier B'),names,index===2?0:2);
    const period=choice(fields,'span',t('Període comú','Periodo común','Common period'),periodOptions,0);
    const output=add(panel,'div','gc-result');
    const message=add(panel,'div','gc-reader');
    message.setAttribute('role','status');
    let preferred=0,previousA=first.value,previousB=second.value;
    function render(){
      const pair=[sectors[+first.value],sectors[+second.value]];
      const allowed=periodOptions.filter(([i])=>pair.every(s=>periods[i].every(y=>s[y])));
      options(period,allowed,preferred);
      const [a,b]=periods[+period.value];
      const dates=years.filter(y=>y>=a&&y<=b&&pair.every(s=>s[y]));
      output.replaceChildren();
      const missing=pair.filter(s=>!s[2023]).map(s=>name(s.i));
      if(missing.length)add(output,'p','gx-note gc-notice',
        missing.join(' · ')+' — '+t('Sense contorn de CryoPyr el 2023. Només es poden comparar el 2000 i el 2011.',
          'Sin contorno de CryoPyr en 2023. Solo se pueden comparar 2000 y 2011.',
          'No CryoPyr outline for 2023. Only 2000 and 2011 can be compared.'));
      const maps=add(output,'div','gc-twin');
      const drawings=shapes(pair,sites,a,b);
      const statuses=[];
      pair.forEach((s,i)=>{
        const col=add(maps,'div','gc-pane');
        const delta=s[b].ha-s[a].ha,change=signed(delta*100/s[a].ha,pct);
        add(col,'strong','gc-name',name(s.i));
        col.append(drawings[i]);
        add(col,'strong','gc-change',change);
        add(col,'span','gc-net',signed(delta,ha));
        statuses.push(name(s.i)+' '+change);
      });
      message.textContent=a+' – '+b+' · '+statuses.join(' · ');
      const legend=add(maps,'div','gc-key');
      add(legend,'span','gc-before',a);
      add(legend,'span','gc-after',b);
      add(legend,'span','',t('Mateixa escala · nord a dalt','Misma escala · norte arriba','Same scale · north up'));
      const info=add(output,'div','gc-info');
      const chart=add(info,'div','gc-chart');
      add(chart,'h4','',t('Superfície de gel','Superficie de hielo','Ice area'));
      const max=Math.max(...pair.flatMap(s=>dates.map(y=>s[y].ha)));
      pair.forEach((s,i)=>{
        const part=add(chart,'div',i?'gc-b':'gc-a');
        add(part,'strong','',name(s.i));
        dates.forEach(y=>{
          const row=add(part,'div','gc-bar');
          add(row,'span','',y);
          bar(row,s[y].ha*100/max);
          add(row,'b','',ha(s[y].ha));
        });
      });
      const details=add(info,'div','gc-facts');
      add(details,'h4','',t('Dades de cada sector','Datos de cada sector','Sector details'));
      const titles=add(details,'div','gc-columns');
      pair.forEach(s=>add(titles,'strong','',name(s.i)));
      function row(label,value){
        add(details,'div','gc-term',label);
        const cols=add(details,'div','gc-columns');
        pair.forEach(s=>add(cols,'span','',value(s)));
      }
      row(t('Massís','Macizo','Massif'),mass);
      row(t('Orientació','Orientación','Aspect'),aspect);
      const other=t('Sense dades','Sin datos','No data');
      row(t('Cota del gel','Cota del hielo','Ice elevation')+' · 2023',s=>s[2023]?fmt(s[2023].min)+'–'+fmt(s[2023].max)+' m':other);
      row(t('Canvi mitjà de gruix','Cambio medio de espesor','Mean thickness change')+' · 2020–2023',
        s=>Number.isFinite(s.thickness)?signed(s.thickness,fmt)+' m':other);
      const actions=add(details,'div','gc-columns gc-actions');
      pair.forEach(s=>profile(actions,s.i,t('Fitxa','Ficha','Profile')));
      add(output,'p','gx-note',t(
        'El canvi net de superfície es calcula respecte a l’any inicial. Les diferències entre inventaris poden afectar la comparació. Les cotes i el gruix tenen dates pròpies.',
        'El cambio neto de superficie se calcula respecto al año inicial. Las diferencias entre inventarios pueden afectar a la comparación. Las cotas y el espesor tienen fechas propias.',
        'Net area change is relative to the starting year. Different mapping methods can affect the comparison. Elevation and thickness have their own dates.'));
      sources(output,years.filter(y=>dates.includes(y)||(y===2023&&pair.some(s=>s[y]))));
      previousA=first.value;
      previousB=second.value;
    }
    first.onchange=()=>{
      if(first.value===second.value)second.value=previousA;
      render();
    };
    second.onchange=()=>{
      if(first.value===second.value)first.value=previousB;
      render();
    };
    period.onchange=()=>{preferred=+period.value;render();};
    function update(i){
      if(sectors[i]){
        first.value=i;
        first.onchange();
      }
    }
    update.state=()=>({ca:+first.value,cb:+second.value,cp:+period.value});
    update.restore=params=>{
      query(params,'ca',first);
      query(params,'cb',second);
      if(first.value===second.value)second.value=+first.value===2?0:2;
      if(/^[012]$/.test(params.get('cp')))preferred=+params.get('cp');
      render();
    };
    render();
    return update;
  };

  window.gelGrups=function(ctx){
    const {root,sectors,index}=ctx;
    const {t,fmt,ha,pct,name,aspect,mass,names,profile,sources}=shared(ctx);
    const panel=add(root,'div','gc-groups');
    const head=add(panel,'div','gx-subhead');
    add(head,'h3','',t('El gel per grups','El hielo por grupos','Ice by group'));
    const controls=add(panel,'div','gc-fields');
    const mode=choice(controls,'dimension',t('Agrupa per','Agrupar por','Group by'),[
      ['m',t('Massís','Macizo','Massif')],
      ['o',t('Orientació','Orientación','Aspect')],
      ['z',t('Cota mínima','Cota mínima','Lowest elevation')]
    ],'m');
    const metric=choice(controls,'metric',t('Indicador','Indicador','Metric'),[
      ['ha',t('Àrea final','Área final','End area')],
      ['loss',t('Pèrdua (ha)','Pérdida (ha)','Loss (ha)')],
      ['pct',t('Pèrdua (%)','Pérdida (%)','Loss (%)')]
    ],'ha');
    const period=choice(controls,'period',t('Període','Periodo','Period'),periodOptions,0);
    const focus=choice(controls,'focus',t('Destaca','Destacar','Highlight'),[
      ['',t('Cap sector','Ningún sector','No sector')],...names
    ],index);
    const output=add(panel,'div','gc-result');
    const status=add(panel,'div','gc-reader');
    status.setAttribute('role','status');
    let preferred=0;
    function zone(s){
      if(mode.value==='m')return mass(s);
      if(mode.value==='o')return aspect(s);
      const h=s[2023].min;
      return h<2500?0:h<2750?1:h<3000?2:3;
    }
    const bands=['< '+fmt(2500),fmt(2500)+'–'+fmt(2749),fmt(2750)+'–'+fmt(2999),'≥\u00a0'+fmt(3000)];
    function render(){
      const altitude=mode.value==='z';
      options(period,altitude?periodOptions.filter(([i])=>periods[i][1]===2023):periodOptions,preferred);
      const [a,b]=periods[+period.value];
      const focusId=focus.value===''?null:+focus.value;
      const rows=sectors.filter(s=>s[a]&&s[b]&&(!altitude||Number.isFinite(s[b].min)));
      const groups=new Map();
      rows.forEach(s=>{
        const key=zone(s);
        if(!groups.has(key))groups.set(key,{key,members:[],from:0,to:0});
        const data=groups.get(key);
        data.from+=s[a].ha;
        data.to+=s[b].ha;
        data.members.push(s);
      });
      const value=(from,to)=>metric.value==='ha'?to:metric.value==='loss'?from-to:100*(from-to)/from;
      const label=metric.value==='pct'?pct:ha;
      const list=Array.from(groups.values());
      for(const row of list)row.value=value(row.from,row.to);
      list.sort((l,r)=>altitude?l.key-r.key:r.value-l.value);
      output.replaceChildren();
      const chosen=rows.find(s=>s.i===focusId);
      const summary=rows.length+' '+t('sectors amb dades','sectores con datos','sectors with data')+' · '+a+' – '+b;
      status.textContent=summary;
      add(output,'p','gx-note',summary+'. '+t('Obre cada grup per veure’n els sectors.','Abre cada grupo para ver sus sectores.','Open each group to see its sectors.'));
      if(altitude)add(output,'p','gx-note gc-notice',t(
        'Agrupació segons la cota mínima del gel el 2023. Només s’ofereixen períodes que acaben aquell any.',
        'Agrupación según la cota mínima del hielo en 2023. Solo se ofrecen periodos que terminan ese año.',
        'Sectors are grouped by their lowest ice elevation in 2023. Only periods ending that year are available.'));
      if(focusId!=null&&!chosen)add(output,'p','gx-note gc-notice',name(focusId)+' · '+t(
        'Sense perímetre el 2023. No s’inclou en aquests totals.',
        'Sin perímetro en 2023. No se incluye en estos totales.',
        'No 2023 outline. Excluded from these totals.'));
      const maximum=metric.value==='pct'?100:Math.max(...list.map(row=>row.value));
      const chart=add(output,'div','gc-breakdown');
      list.forEach(({key,members,value:total})=>{
        const active=members.includes(chosen);
        const row=add(chart,'details','gc-group'+(active?' gc-active':''));
        row.dataset.group=String(members[0].i);
        row.addEventListener('toggle',()=>{if(row.isConnected)ctx.changed?.();});
        const summary=add(row,'summary','gc-summary');
        const line=add(summary,'span','gc-line');
        const title=add(line,'span','gc-label',altitude?bands[key]+'\u00a0m':key);
        add(title,'small','',' ('+members.length+')');
        add(line,'strong','',label(total));
        bar(summary,100*total/maximum);
        const individual=s=>value(s[a].ha,s[b].ha);
        if(active)add(summary,'span','gc-highlight',name(chosen.i)+' · '+label(individual(chosen)));
        const entries=add(row,'div','gc-members');
        members.sort((l,r)=>individual(r)-individual(l)).forEach(s=>{
          const member=add(entries,'div','gc-line'+(s===chosen?' gc-picked':''));
          profile(member,s.i,name(s.i));
          add(member,'span','',label(individual(s)));
        });
      });
      add(output,'p','gx-note',t(
        'Només es compten els sectors cartografiats en els dos anys. A la Maladeta només hi entra el cos oriental. Els límits depenen del mètode de cada inventari.',
        'Solo se cuentan los sectores cartografiados en ambos años. En la Maladeta solo se incluye el cuerpo oriental. Los límites dependen del método de cada inventario.',
        'Only sectors mapped in both years are counted. Only Eastern Maladeta is included. Boundaries reflect the methods used in each inventory.')+
        (metric.value==='pct'?' '+t(
          'La pèrdua percentual es calcula sobre la superfície inicial total de cada grup.',
          'La pérdida porcentual se calcula sobre la superficie inicial total de cada grupo.',
          'Percentage loss is relative to each group’s total initial area.'):''));
      sources(output,[a,b],mode.value);
    }
    mode.onchange=metric.onchange=focus.onchange=render;
    period.onchange=()=>{preferred=+period.value;render();};
    function update(i){
      if(sectors[i])focus.value=i;
      render();
    }
    update.state=()=>{
      const state={gd:mode.value,gv:metric.value,gp:+period.value,gh:focus.value||'none'};
      const opened=Array.from(output.querySelectorAll('details[open]'),el=>el.dataset.group);
      if(opened.length)state.go=opened.join('.');
      return state;
    };
    update.restore=params=>{
      query(params,'gd',mode);
      query(params,'gv',metric);
      if(params.get('gh')==='none')focus.value='';else query(params,'gh',focus);
      if(/^[012]$/.test(params.get('gp')))preferred=+params.get('gp');
      render();
      const opened=(params.get('go')||'').split('.');
      output.querySelectorAll('details').forEach(el=>{el.open=opened.includes(el.dataset.group);});
    };
    render();
    return update;
  };
})();
