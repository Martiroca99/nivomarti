// Les superfícies de cada inventari es mostren per separat, amb el seu àmbit.
(() => {
  'use strict';
  const lang = document.documentElement.lang.slice(0,2);
  const t = (ca, es, en) => lang === 'es' ? es : lang === 'en' ? en : ca;
  const $ = id => document.getElementById(id);
  const num = new Intl.NumberFormat(t('ca-ES','es-ES','en-GB'), {maximumFractionDigits:2,useGrouping:'always'});
  const fmt = n => num.format(n);
  const ha = n => fmt(n)+' ha', metres = n => fmt(n)+' m', m2 = n => fmt(Math.round(n*10000))+' m²';
  // Variació mitjana del gruix del gel (m) en el conjunt del període, no per any.
  // Izagirre et al. (2024), pàg. 7, https://doi.org/10.1007/s10113-024-02333-1
  // Noms de les unitats de CryoPyr. La Maladeta occidental queda fora de la mesura.
  const gruix = new Map([
    ['Aneto',-7.8], ['Monte Perdido',-8.5], ['Ossoue',-9.1], ['Maladeta Oriental',-7.6],
    ['Gabietous',-7.2], ['Taillon',-9.1], ['Llardana',-6.2], ['Oulettes de Gaube',-5.5],
    ['Seil de la Baque',-8.1], ['Tempestades',-7.5], ['Infierno Central',-5.4], ['Petit Vignemale',-6.6]
  ]);
  const estudi = 'https://doi.org/10.1007/s10113-024-02333-1';
  const origen = 'https://doi.org/10.5281/zenodo.24463239';
  const moraine = 'https://www.asso-moraine.fr/glaciers';

  function bloc(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function link(text, href) {
    const a = bloc('a','',text);
    a.href = href;
    return a;
  }

  // Vista ortogonal local. Conserva la proporció entre els dos eixos i els forats.
  // L'escala es calcula per a cada silueta. No s'usen els píxels per estimar àrees.
  function silueta(anells, lat, actual, nom) {
    const xy = anells.map(r => r.map(([x,y])=>[x*111320*Math.cos(lat*Math.PI/180), -y*111100]));
    const punts = xy.flat(), xs = punts.map(p=>p[0]), ys = punts.map(p=>p[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs)-x0, h = Math.max(...ys)-y0;
    const k = Math.min(196/w,100/h), dx = (240-w*k)/2, dy = (120-h*k)/2;
    const d = xy.map(r=>'M'+r.map(([x,y])=>[(dx+(x-x0)*k).toFixed(1),(dy+(y-y0)*k).toFixed(1)].join(',')).join('L')+'Z').join('');
    const escala = [1000,500,200,100,50,20,10,5,1].find(m=>m*k<=88);
    const fit = $('gel-fit');
    const vista = bloc(fit ? 'button' : 'div','gel-planta');
    const etiqueta = (actual ? 'CryoPyr · 2023' : 'RGI · 2011');
    const titol = nom+' · '+etiqueta;
    if (fit) {
      vista.type = 'button';
      vista.setAttribute('aria-label', fit.getAttribute('aria-label')+' · '+titol);
      vista.onclick = () => {
        fit.click();
        fit.focus({preventScroll:true});
        $('compare').scrollIntoView({block:'start'});
      };
    } else {
      vista.setAttribute('role','img');
      vista.setAttribute('aria-label', titol);
    }
    const color = actual?'#ff9cca':'#69e7ff';
    vista.innerHTML = '<svg aria-hidden="true" viewBox="0 0 240 148" fill="none">'+
      '<path d="'+d+'" stroke="'+color+'" stroke-width="1.5" fill="'+color+'" fill-opacity=".54" fill-rule="evenodd" stroke-linejoin="round"/>'+
      '<path d="M17 11l-5 15 5-3 5 3Z" fill="#ecf8ff"/><text x="17" y="39" text-anchor="middle">N</text>'+
      '<path d="M13 131v5h'+(k*escala).toFixed(2)+'v-5" stroke="#fff" stroke-width="2"/>'+
      '<text x="13" y="126">'+escala+'\u00a0m</text><text x="228" y="136" text-anchor="end">'+etiqueta+'</text></svg>';
    if (fit) vista.append(bloc('span','',fit.textContent.trim() || fit.title));
    return vista;
  }

  function sector(i, sites, actual, rgi, ids, items, massissos, obreFitxa) {
    const caixa = $('gel-perfil');
    const [nom,,sup,,lat] = sites[i], files = items.filter(r => r[9]===i);
    const area = actual ? actual[1] : sup;
    const rings = actual ? actual[4].flat() : ids.flatMap(id=>rgi[id][2]);
    const cos = bloc('div','gel-lectura');
    const llista = bloc('dl','gel-xifres');
    function dada(label,valor,peu) {
      const col = bloc('div'), valorEl = bloc('dd','',valor);
      if (peu) {
        const petit = bloc('small');
        petit.append(peu);
        valorEl.append(petit);
      }
      col.append(bloc('dt','',label),valorEl);
      llista.append(col);
    }
    const unitat = i===3 ? t('Maladeta oriental','Maladeta oriental','Eastern Maladeta') : nom;
    const font = actual ? 'CryoPyr' : 'Moraine';
    const cap = bloc('div','gel-context');
    cap.append(bloc('strong','',massissos[files[0][2]]),link(unitat+' · '+font+' 2023',actual ? origen : moraine));
    if (area!=null) dada(t('Superfície','Superficie','Area'),ha(area),m2(area));
    if (actual) {
      const [key,,min,max] = actual, canvi = gruix.get(key);
      dada(t('Cotes del gel','Cotas del hielo','Ice elevation'),fmt(min)+'–'+metres(max),
        t('Desnivell de ','Desnivel de ','Vertical range of ')+metres(max-min));
      if (canvi!=null) {
        dada(t('Canvi mitjà de gruix','Cambio medio de espesor','Mean thickness change'),'−'+metres(-canvi),
          link(t('Total del període','Total del periodo','Period total')+' 2020–2023',estudi));
      }
    } else {
      dada(t('Estat segons Moraine','Estado según Moraine','Moraine classification'),
        t('Gel residual','Hielo residual','Residual ice'),t('Contorn del 2011','Contorno de 2011','2011 outline'));
    }
    const connexions = bloc('div','gel-vincles');
    connexions.append(bloc('span','',t('Inventari OPCC','Inventario OPCC','OPCC inventory')));
    for (const r of files) {
      const a = link(r[1]+' ↓',location.pathname+location.search+'#ag-'+r[0]);
      a.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button!==0) return;
        e.preventDefault();
        obreFitxa(r[0]);
        $('card').tabIndex=-1;
        $('card').focus({preventScroll:true});
        $('card').scrollIntoView({block:'center'});
      };
      connexions.append(a);
    }
    cos.append(cap,llista,connexions);
    caixa.replaceChildren(silueta(rings,lat,actual,unitat),cos);
  }

  function aparell(r,items) {
    const [id,,m,,,desaparicio,abans,ara] = r;
    const stats = $('card').querySelector('.stats');
    const [inici,final] = stats.children;
    // L'OPCC dona per al núm. 86 la superfície conjunta del massís.
    if (id===86) {
      final.replaceChildren(bloc('b','',ha(ara)),t('Total del massís','Total del macizo','Whole massif'));
    }
    if (abans!=null) inici.append(bloc('small','',m2(abans)));
    if (ara!=null) final.append(bloc('small','',m2(ara)));
    if (desaparicio) final.replaceChildren(bloc('b','',t('Extingit','Extinto','Gone')),t('Estat el 2024','Estado en 2024','2024 status'));
    const extra = bloc('div','gel-canvi');
    extra.translate=false;
    if (abans>0 && ara!=null && !desaparicio && id!==86) {
      const queda = 100*ara/abans;
      const pct = fmt(+queda.toFixed(1))+' %';
      const text = bloc('p');
      text.append(t('Es conserva un ','Se conserva un ',''),bloc('strong','',pct),
        t(' de la superfície de la Petita Edat de Gel segons la fitxa de l’OPCC.',' de la superficie de la Pequeña Edad de Hielo según la ficha del OPCC.',' of the Little Ice Age area remains in the latest estimate on record.'));
      const bar = bloc('div','gel-proporcio'), seg = bloc('i');
      seg.style.width = queda+'%';
      bar.setAttribute('aria-hidden','true');
      bar.append(seg);
      extra.append(text,bar,bloc('small','',t('Pèrdua estimada de ','Pérdida estimada de ','Estimated loss of ')+ha(+(abans-ara).toFixed(2))+
        t('. La data de la mesura recent varia segons la fitxa.','. La fecha de la medición reciente varía según la ficha.',' based on OPCC figures. Observation dates vary by record.')));
    } else if (ara==null && !desaparicio) {
      extra.append(bloc('p','',t('Falta una superfície individual comparable per a la campanya de referència.','Falta una superficie individual comparable para la campaña de referencia.','No comparable individual area is available for the reference survey.')));
    }
    const veins = items.filter(v=>v[2]===m), vius=veins.filter(v=>!v[5]).length;
    const mass = bloc('div','gel-massis');
    mass.append(bloc('span','',t('Amb gel al massís el 2024','Con hielo en el macizo en 2024','With ice in this massif in 2024')),
      bloc('b','',vius+t(' de ',' de ',' of ')+veins.length));
    extra.append(mass);
    stats.after(extra);
  }
  window.fitxesGel={sector,aparell,gruixPerNom:nom=>gruix.get(nom)};
})();
