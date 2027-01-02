/* Ossoue. R. Marti et al. (2015), The Cryosphere 9, 1773–1795.
   https://doi.org/10.5194/tc-9-1773-2015 · CC BY 3.0
   Fig. 6. Traçat manual del límit negre georeferenciat sobre 9 marques E i 5 N
   de la quadrícula UTM 31N, reprojectat a [lat, lon] amb PROJ. 3,75 m/píxel
   aproximadament. La precisió de la figura no permet mesurar reculades locals.
   Fig. 2. Els dos enquadraments es mostren retallats i comprimits, sense deformació. */
(() => {
  'use strict';
  const ossoue1850 = [[42.77262,-0.149689],[42.772835,-0.149241],[42.772948,-0.148834],[42.772787,-0.148551],[42.773015,-0.147646],[42.773062,-0.147144],[42.772871,-0.146721],[42.77282,-0.146123],[42.772969,-0.145626],[42.773051,-0.14508],[42.773036,-0.144392],[42.772955,-0.143654],[42.773144,-0.14293],[42.77323,-0.142292],[42.773073,-0.141826],[42.773123,-0.141233],[42.772972,-0.140583],[42.772953,-0.140032],[42.77256,-0.139553],[42.772379,-0.138765],[42.772462,-0.138173],[42.772679,-0.13768],[42.772931,-0.137142],[42.773279,-0.136793],[42.773599,-0.136213],[42.773748,-0.135716],[42.773874,-0.134852],[42.77396,-0.134168],[42.774107,-0.133763],[42.774253,-0.133358],[42.774402,-0.132861],[42.774555,-0.132227],[42.774674,-0.131591],[42.774795,-0.130863],[42.775016,-0.130233],[42.775162,-0.129827],[42.775674,-0.12967],[42.775792,-0.12908],[42.776075,-0.128635],[42.776228,-0.128001],[42.776446,-0.127462],[42.776224,-0.126901],[42.776071,-0.126297],[42.775956,-0.125557],[42.775739,-0.124813],[42.775519,-0.124206],[42.775299,-0.123599],[42.775011,-0.122988],[42.77472,-0.122469],[42.774457,-0.122181],[42.774253,-0.122216],[42.774178,-0.122488],[42.774087,-0.123354],[42.773994,-0.124267],[42.773903,-0.125133],[42.773785,-0.125723],[42.773635,-0.126266],[42.773422,-0.126622],[42.773218,-0.126658],[42.773054,-0.126466],[42.772962,-0.126095],[42.772916,-0.125313],[42.772826,-0.124896],[42.772594,-0.124701],[42.772325,-0.124641],[42.772083,-0.124812],[42.771837,-0.125167],[42.77162,-0.12566],[42.771506,-0.126113],[42.771377,-0.127115],[42.771217,-0.128024],[42.771137,-0.128478],[42.77096,-0.128745],[42.770716,-0.129007],[42.770503,-0.129363],[42.770264,-0.129443],[42.770068,-0.129204],[42.7698,-0.129099],[42.769628,-0.129182],[42.769428,-0.130318],[42.769479,-0.130916],[42.7694,-0.131325],[42.769011,-0.131947],[42.76885,-0.132902],[42.768633,-0.133395],[42.768247,-0.13388],[42.768089,-0.134697],[42.767601,-0.135223],[42.767421,-0.135626],[42.767471,-0.136271],[42.767378,-0.137183],[42.767398,-0.137688],[42.767518,-0.138244],[42.76768,-0.138527],[42.768049,-0.138638],[42.768247,-0.138831],[42.768437,-0.139299],[42.768426,-0.139711],[42.768209,-0.140205],[42.768129,-0.140659],[42.76828,-0.141308],[42.768505,-0.141778],[42.76855,-0.142606],[42.768744,-0.142936],[42.768685,-0.14385],[42.768599,-0.144488],[42.768683,-0.145134],[42.768667,-0.145729],[42.768748,-0.146467],[42.768729,-0.147153],[42.768851,-0.147664],[42.768834,-0.148259],[42.769058,-0.148729],[42.769112,-0.149236],[42.769376,-0.149478],[42.769745,-0.149589],[42.770043,-0.149833],[42.770519,-0.149766],[42.770989,-0.149927],[42.771292,-0.149988],[42.771707,-0.149643],[42.771983,-0.149473],[42.77262,-0.149689]];
  const source = 'https://tc.copernicus.org/articles/9/1773/2015/tc-9-1773-2015.pdf#page=';
  const cc = 'https://creativecommons.org/licenses/by/3.0/';
  const opcc = 'https://criosfera.opcc-ctp.org/ca/aparato-glaciar/';
  const aerialFR = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&FORMAT=image/jpeg&TILEMATRIX={z}&TILECOL={x}&TILEROW={y}&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM';
  const aerialES = 'https://tms-pnoa-ma.idee.es/1.0.0/pnoa-ma/{z}/{x}/{-y}.jpeg';
  const point = ([lon,lat]) => [lat,lon];
  const ring = r => r.map(point);
  const el = (parent,tag,cls,label) => {
    const node = document.createElement(tag);
    if(cls) node.className = cls;
    if(label != null) node.textContent = label;
    parent.append(node);
    return node;
  };
  function icon(parent,d,size=20) {
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('width',size);
    svg.setAttribute('height',size);
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','gm-icon');
    const path=document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);
    svg.append(path);
    parent.prepend(svg);
  }
  function button(parent,title,fn) {
    const b = el(parent,'button','gm-button',title);
    b.type = 'button';
    b.onclick = fn;
    return b;
  }
  function link(parent,title,url) {
    const a=el(parent,'a','',title);
    a.href=url;
    a.target='_blank';
    a.rel='noopener';
    return a;
  }
  // WMS 1.3.0, EPSG:4326. Les dues ortofotos de cada sector tenen la mateixa caixa
  // [sud,oest,nord,est], 960 × 640. Vistes de context de 1080 × 720 pels arcs més extensos.
  const boxes=[[42.63068,0.63089,42.64869,0.6676],[42.67586,0.02581,42.68511,0.04467],[42.76497,-0.15261,42.77814,-0.1257],[42.6457,0.62498,42.65789,0.64984],[42.69309,-0.06155,42.69737,-0.05279],[42.69222,-0.04617,42.69803,-0.03431],[42.6523,0.42495,42.65659,0.43371],[42.77504,-0.15152,42.78298,-0.13531],[42.69201,0.48784,42.69899,0.50208],[42.6245,0.66219,42.6296,0.67259],[42.70151,0.02651,42.70628,0.03625],[42.78142,-0.26429,42.78632,-0.25429],[42.70322,0.0179,42.70751,0.02665],[42.71567,0.12531,42.71995,0.13406],[42.72302,0.13685,42.72829,0.14762],[42.83673,-0.28989,42.84129,-0.28056],[42.79648,1.08533,42.80076,1.09408],[42.77354,-0.14208,42.77782,-0.13333]];
  const contexts={"0":[42.62731,0.61949,42.6565,0.679],"1":[42.67,-0.004,42.706,0.0694],"2":[42.762,-0.156,42.782,-0.11518],"3":[42.6433,0.61617,42.66412,0.65865],"6":[42.65126,0.41919,42.66031,0.43765],"9":[42.62278,0.6539,42.63767,0.68426]};
  // ERHIN, morrenes de la PEG. Trams oberts. Procediment i fonts a img/glaceres/historia/FONTS.md.
  const arcs={"0":[[[42.642193,0.639061],[42.642774,0.638718],[42.64343,0.638794],[42.644021,0.639151],[42.644609,0.639275],[42.645097,0.639589],[42.64538,0.640048],[42.645562,0.640697],[42.645882,0.641342],[42.646301,0.641704],[42.646724,0.642347],[42.64692,0.643883],[42.647244,0.644808],[42.647814,0.646054],[42.648662,0.647432],[42.649158,0.648306],[42.649345,0.649328],[42.650082,0.650149],[42.650231,0.650892],[42.65066,0.651955],[42.651081,0.652411],[42.651197,0.653248],[42.651881,0.655192],[42.653018,0.657496],[42.653129,0.658007],[42.652998,0.658431],[42.652725,0.658672],[42.651896,0.658554],[42.65103,0.658298],[42.650132,0.658182],[42.649611,0.657916],[42.648891,0.658216],[42.648096,0.658097],[42.64743,0.657368],[42.647124,0.65761],[42.646534,0.657392],[42.646366,0.657677],[42.646447,0.658515],[42.646429,0.659637],[42.64691,0.661819],[42.64753,0.664091],[42.647785,0.665019],[42.647791,0.665486],[42.647589,0.665771],[42.646966,0.665648],[42.645714,0.664888],[42.643558,0.663685],[42.641886,0.662562],[42.641224,0.662067],[42.640914,0.662122],[42.640479,0.663021],[42.640273,0.663073],[42.639611,0.662624],[42.638564,0.661718],[42.638324,0.661818],[42.638085,0.662011],[42.637665,0.661556],[42.637646,0.660295],[42.637605,0.659876],[42.637324,0.659463]]],"3":[[[42.652685,0.629956],[42.65313,0.629757],[42.653442,0.629842],[42.653966,0.630271],[42.654367,0.630587],[42.654571,0.630394],[42.654874,0.629942],[42.655131,0.629818],[42.655565,0.630017],[42.655955,0.63073],[42.656608,0.631716],[42.656833,0.631804],[42.657174,0.631537],[42.657511,0.630991],[42.657994,0.631047],[42.658894,0.631256],[42.659792,0.631325],[42.660034,0.631365],[42.660039,0.631715],[42.659821,0.632142],[42.659313,0.632716],[42.659479,0.633436],[42.659748,0.634176],[42.660402,0.635209],[42.660877,0.63585],[42.661525,0.636556],[42.661721,0.636972],[42.661642,0.637464],[42.661357,0.637986],[42.659771,0.637983],[42.659621,0.638314],[42.659558,0.63876],[42.659705,0.639316],[42.660095,0.640053],[42.660219,0.640307],[42.660258,0.640562],[42.660071,0.640778],[42.659901,0.640946],[42.659906,0.641226],[42.660137,0.64171],[42.660489,0.642191],[42.660476,0.642495],[42.660342,0.642756],[42.660017,0.642928],[42.659687,0.642774],[42.659375,0.642619],[42.65796,0.642588],[42.65744,0.642345],[42.657059,0.642262],[42.656727,0.641944],[42.656158,0.641983],[42.656011,0.642501],[42.655515,0.642795],[42.655328,0.642963],[42.655334,0.643337],[42.655515,0.643963],[42.65538,0.64413],[42.654893,0.643863],[42.654289,0.643833],[42.653849,0.643214],[42.653209,0.643092],[42.652685,0.642615],[42.652066,0.642726],[42.652034,0.642913],[42.65258,0.643646],[42.653417,0.6443],[42.653358,0.644933],[42.653226,0.645357],[42.652865,0.64546],[42.652139,0.645293],[42.651219,0.644921],[42.65044,0.644662]]],"6":[[[42.654591,0.42647],[42.65499,0.426457],[42.655583,0.426182],[42.655764,0.425579],[42.655728,0.425307],[42.655631,0.424949],[42.655895,0.424348],[42.656579,0.423267],[42.656907,0.423124],[42.657386,0.423285],[42.657641,0.424105],[42.657769,0.424493],[42.657854,0.424923],[42.658418,0.425499],[42.658871,0.425901],[42.659115,0.426237],[42.659262,0.427678],[42.6591,0.428367],[42.658831,0.429195],[42.658504,0.429764],[42.658322,0.430439],[42.657997,0.430894],[42.657152,0.431685],[42.656509,0.432327]]],"9":[[[42.628821,0.662204],[42.629437,0.66186],[42.630387,0.661975],[42.630707,0.662666],[42.6311,0.66359],[42.631057,0.664151],[42.630912,0.664879],[42.631076,0.665482]],[[42.631127,0.666578],[42.631261,0.667508],[42.631583,0.668293],[42.631832,0.668823]],[[42.633541,0.671299],[42.633891,0.671687],[42.634466,0.672092],[42.635204,0.673006],[42.635486,0.673418],[42.635755,0.674158],[42.635954,0.674807],[42.635926,0.675251],[42.635691,0.675678],[42.635163,0.676112],[42.634424,0.676296],[42.634113,0.676187],[42.633629,0.67613]],[[42.631538,0.674622],[42.630773,0.674222],[42.63025,0.673793],[42.629674,0.673294],[42.629485,0.673393],[42.629341,0.674144],[42.629072,0.674595],[42.628559,0.674865],[42.628147,0.674993]]]};
  // Schrader (1874) segons López-Moreno et al. (2016), fig. 1. No s’ha reconstruït el tram ocult.
  const marbore=[[42.683269,0.049152],[42.683864,0.048592],[42.684166,0.048116],[42.684637,0.046765],[42.684802,0.045988],[42.684712,0.045296],[42.684952,0.044424],[42.685117,0.043696],[42.685422,0.041747],[42.685618,0.041168],[42.68595,0.040939],[42.686635,0.04107],[42.687726,0.040878],[42.688493,0.040621],[42.688911,0.039905],[42.689364,0.039191],[42.690002,0.038339],[42.690457,0.037575],[42.6907,0.036605],[42.691098,0.03525],[42.691535,0.033799],[42.69204,0.032498],[42.69253,0.031786],[42.692726,0.031206],[42.693506,0.030459],[42.693977,0.029107],[42.694534,0.027219],[42.695108,0.02602],[42.695625,0.024278],[42.695904,0.023309],[42.695784,0.022371],[42.695591,0.021478],[42.695939,0.021985],[42.69631,0.023034],[42.696668,0.023199],[42.697152,0.022683],[42.697682,0.021825],[42.697695,0.021334],[42.697505,0.020294],[42.698736,0.020305],[42.699501,0.020096],[42.700052,0.019828],[42.700601,0.01961],[42.700667,0.018484],[42.700209,0.01797],[42.699207,0.017529],[42.698486,0.017396],[42.697083,0.017082],[42.696366,0.016802],[42.695508,0.016368],[42.693772,0.016284],[42.693008,0.016443],[42.692371,0.017247],[42.691993,0.017867],[42.691764,0.018297],[42.691591,0.019369],[42.691392,0.020047],[42.690745,0.021242],[42.690161,0.022785],[42.689738,0.023697],[42.689408,0.023877],[42.68878,0.022963],[42.688594,0.023151],[42.688579,0.023739],[42.688309,0.024364],[42.687747,0.025073],[42.687548,0.025751],[42.687555,0.026831],[42.687428,0.027561],[42.687096,0.02779],[42.68591,0.027438],[42.684838,0.026895],[42.684334,0.026773],[42.683271,0.027261],[42.682841,0.028467],[42.682044,0.029852],[42.681762,0.030918],[42.68134,0.03183],[42.679972,0.031518],[42.679143,0.031379],[42.678478,0.031887],[42.678017,0.032895],[42.677585,0.03415],[42.677139,0.035944],[42.67701,0.036723],[42.676695,0.036315],[42.676549,0.034983],[42.676202,0.034426],[42.675702,0.035531],[42.676027,0.036921],[42.676238,0.038502],[42.676316,0.039683],[42.676112,0.041882],[42.676709,0.042598],[42.677353,0.042875],[42.678039,0.042958],[42.679182,0.042179],[42.679879,0.041869],[42.680989,0.042316],[42.681703,0.042695],[42.681907,0.043196],[42.681879,0.045599],[42.682005,0.047667],[42.682221,0.049101]];
  window.gelArxiu = t=>{
    const stories=[
      t('El 2006 es va separar un fragment de gel sota la punta Oliveras. El 2022 ja havia desaparegut.',
        'En 2006 se separó un fragmento de hielo bajo la punta Oliveras. En 2022 ya había desaparecido.',
        'In 2006 a patch of ice broke away below Punta Oliveras. By 2022 it had disappeared.'),
      t('El 2023 la glacera inferior es va fragmentar. Al graó de dalt, el gel havia deixat de mostrar signes de moviment.',
        'En 2023 se fragmentó el glaciar inferior. En el escalón superior, el hielo había dejado de mostrar signos de movimiento.',
        'The lower glacier split in 2023. On the upper ledge, the ice had stopped showing signs of movement.'),
      t('Les morrenes encara dibuixen el límit que assolia la glacera cap al 1850. Un segle de fotografies permet seguir com ha anat aflorant la roca.',
        'Las morrenas aún dibujan el límite del glaciar hacia 1850. Un siglo de fotografías permite seguir cómo ha ido aflorando la roca.',
        'Moraines still mark the edge of the glacier around 1850. A century of photographs shows the rock emerging as the ice thinned.'),
      t('Durant els anys noranta el gel es va separar en dos cossos a la Torre Cordier. El 2023 el sector occidental ja no mostrava senyals de moviment.',
        'En los años noventa el hielo se dividió en dos cuerpos junto a la Torre Cordier. En 2023 el sector occidental ya no mostraba señales de movimiento.',
        'In the 1990s the ice split in two near Torre Cordier. By 2023 the western section no longer showed signs of movement.'),
      t('Entre el 2020 i el 2022, un despreniment va cobrir de roques part del gel. Sota la superfície fosca encara hi ha gel a les imatges del 2022.',
        'Entre 2020 y 2022 un desprendimiento cubrió de rocas parte del hielo. En las imágenes de 2022 aún hay hielo bajo la superficie oscura.',
        'A rockfall buried part of the ice between 2020 and 2022. In the 2022 images there is still ice beneath the dark debris.'),
      t('Les morrenes situen l’antic front molt més avall. A la Petita Edat del Gel la llengua del Taillon arribava a fer 1,44\u00a0km de llarg.',
        'Las morrenas sitúan el antiguo frente mucho más abajo. En la Pequeña Edad de Hielo la lengua del Taillón alcanzó 1,44\u00a0km de longitud.',
        'Moraines mark the former front far downslope. During the Little Ice Age the Taillon glacier reached a length of 1.44\u00a0km.'),
      t('Entre el 1985 i el 2024 el gel va abandonar bona part del vessant fins a quedar arrecerat al peu de la cresta del Posets i les Espases.',
        'Entre 1985 y 2024 el hielo se retiró ladera arriba hasta quedar al pie de la cresta de Posets y las Espadas.',
        'Between 1985 and 2024 the ice retreated up the slope to the foot of the ridge linking Posets and Las Espadas.'),
      t('Als anys noranta, una roca que aflorava al centre va dividir el front en dues llengües. Després, el gel va recular fins a quedar per damunt de la roca.',
        'En los años noventa, una roca que afloró en el centro dividió el frente en dos lenguas. Más tarde, el hielo retrocedió por encima de la roca.',
        'In the 1990s a rock outcrop split the front into two tongues. The ice later retreated above the outcrop.'),
      t('El 1986 encara hi havia geleres al graó inferior, vora el llac del Portilló. En menys de deu anys van desaparèixer.',
        'En 1986 aún quedaban heleros en el escalón inferior, cerca del lago del Portillón. Desaparecieron en menos de diez años.',
        'In 1986 small ice bodies still survived on the lower ledge near Lac du Portillon. They disappeared within a decade.'),
      t('El 2004 es va separar una porció del costat oriental de la glacera. El 2012 aquest fragment ja s’havia fos del tot.',
        'En 2004 se separó una porción del lado oriental del glaciar. En 2012 este fragmento ya se había fundido por completo.',
        'Ice broke away on the eastern side of the glacier in 2004. By 2012 that fragment had melted away.'),
      t('Als anys noranta va cessar el moviment. A partir del 2017, el gel va començar a separar-se en dos fragments al peu de les canals.',
        'En los años noventa cesó el movimiento. A partir de 2017 el hielo empezó a dividirse en dos fragmentos al pie de las canales.',
        'The ice stopped flowing in the 1990s. In 2017 it began to split in two at the foot of the gullies.'),
      t('El gel del sector central i el de l’occidental estaven units a la Petita Edat del Gel. L’occidental va desaparèixer el 2012.',
        'Los sectores central y occidental estaban unidos durante la Pequeña Edad de Hielo. El occidental desapareció en 2012.',
        'The central and western ice bodies were joined during the Little Ice Age. The western one disappeared in 2012.'),
      t('El 2017 només quedava una franja de gel sota la paret del Gran Astazou. El 2024 ocupava una hectàrea segons l’OPCC.',
        'En 2017 solo quedaba una franja de hielo bajo la pared del Gran Astazou. En 2024 ocupaba una hectárea según el OPCC.',
        'By 2017 only a strip of ice remained beneath the Grand Astazou wall. The OPCC put its area at one hectare in 2024.'),
      t('L’arxiu conserva dues vistes des del coll de la Múnia, del 1895 i el 2007. Els graons de roca del circ de Tromosa ajuden a situar el gel.',
        'El archivo conserva dos vistas desde el collado de la Munia, de 1895 y 2007. Los escalones de roca del circo de Tromouse ayudan a ubicar el hielo.',
        'The archive includes views from the Col de la Munia in 1895 and 2007. The rock ledges in the Cirque de Troumouse help locate the ice.'),
      t('Les allaus de la muralla de Barroude alimentaven la glacera. Durant la Petita Edat del Gel feia uns 700\u00a0m de llarg i va mantenir el moviment fins cap al 2010.',
        'Los aludes de la muralla de Barroude alimentaban el glaciar. En la Pequeña Edad de Hielo medía unos 700\u00a0m y mantuvo su actividad hasta alrededor de 2010.',
        'Avalanches off the Barroude wall fed the glacier. It was about 700\u00a0m long during the Little Ice Age and remained active until around 2010.'),
      t('El 1985 el lòbul oriental encara feia més de 900\u00a0m de llarg. El 2012 se’n va estimar la longitud en uns 300\u00a0m.',
        'En 1985 el lóbulo oriental aún medía más de 900\u00a0m de largo. En 2012 se estimó su longitud en unos 300\u00a0m.',
        'In 1985 the eastern lobe was still over 900\u00a0m long. By 2012 its estimated length was about 300\u00a0m.'),
      t('És la glacera més oriental del Pirineu. Les canals hi concentren neu i l’ombra de les parets ajuda a conservar el gel, fins i tot en un massís que no arriba als 3.000\u00a0m.',
        'Es el glaciar más oriental del Pirineo. Las canales acumulan nieve y la sombra de las paredes protege el hielo, incluso en un macizo que no alcanza los 3.000\u00a0m.',
        'The easternmost glacier in the Pyrenees survives in a massif below 3,000\u00a0m. Gullies funnel snow into it and the cliffs shade the ice.'),
      t('Fins a començaments del segle XX, el gel s’unia al de les Oulettes de Gaube. En retirar-se la llengua, el Petit Vignemale va quedar penjat a la paret.',
        'Hasta comienzos del siglo XX el hielo se unía al de Oulettes de Gaube. Al retirarse la lengua, el Petit Vignemale quedó colgado en la pared.',
        'Until the early 20th century the ice joined Oulettes de Gaube. As its tongue retreated, Petit Vignemale became a hanging glacier.')
    ];
    const assets='img/glaceres/historia/';
    const article=(volume,page,year,p)=>'https://tc.copernicus.org/articles/'+volume+'/'+page+'/'+year+'/tc-'+volume+'-'+page+'-'+year+'.pdf#page='+p;
    const cc4='https://creativecommons.org/licenses/by/4.0/';
    const mp=article(10,681,2016,8);
    const archivePairs={
      0:{file:'aneto',years:[1982,2022],ratio:'389/220',
        note:t('Les dues estrelles vermelles indiquen el mateix punt. Mira com ha canviat la distància entre la roca i el gel.',
          'Las estrellas rojas marcan el mismo punto. Observa cómo ha cambiado la distancia entre la roca y el hielo.',
          'The red stars mark the same point. Look at how the distance between the rock and the ice has changed.'),
        credits:[['I. Vidaller et al. (2023) · Fig. 2a–b',article(17,3177,2023,7)],['1982 · Fernando Biarge, Fototeca DPH'],['CC BY 4.0',cc4]]},
      1:{file:'montperdut',years:[1981,2011],ratio:'470/340',
        note:t('A finals d’estiu, amb trenta anys de diferència. Fixa’t en la franja de roca que separa els dos pisos de gel.',
          'Finales de verano, con treinta años de diferencia. Fíjate en la franja de roca entre los dos niveles de hielo.',
          'Two late summers, thirty years apart. Look at the band of rock between the two levels of ice.'),
        credits:[['J. I. López-Moreno et al. (2016) · Fig. 4',mp],['CC BY 3.0',cc]]},
      2:{file:'ossoue',years:[1911,2011],ratio:'391/279',
        note:t('Un segle des del mateix vessant. Desplaça la barra i fixa’t en la roca que aflora al centre de la glacera.',
          'Un siglo desde la misma vertiente. Mueve la barra y observa la roca que aflora en el centro del glaciar.',
          'A century on the same slope. Move the slider to see rock emerging in the middle of the glacier.'),
        credits:[['L. Gaurier (1911) · P. René (2011)'],['R. Marti et al. (2015) · Fig. 2',source+8],['CC BY 3.0',cc]]},
      3:{file:'maladeta',years:[1892,2006],ratio:'3/2',
        note:t('Dues perspectives diferents. El 1892, la morrena fotografiada per Eugène Trutat. El juliol del 2006, el vessant encara amb neu.',
          'Dos perspectivas distintas. En 1892, la morrena fotografiada por Eugène Trutat. En julio de 2006, la ladera todavía nevada.',
          'Different viewpoints. Eugène Trutat photographed the moraine in 1892. The July 2006 view shows snow still on the slope.'),
        credits:[['1892 · Eugène Trutat · Bibliothèque de Toulouse · TRU B 117','https://commons.wikimedia.org/wiki/File:Moraine_du_glacier_de_la_Maladetta,_Luchon_(environs),_24_ao%C3%BBt_1892_(8140994717).jpg'],
          [t('Domini públic','Dominio público','Public domain')],['2006 · Pablo Moratinos','https://commons.wikimedia.org/wiki/File:Maladeta.jpg'],['CC BY-SA 2.5','https://creativecommons.org/licenses/by-sa/2.5/']]},
      4:{file:'gabietous',years:[2020,2022],ratio:'482/356',
        note:t('Vols de dron del setembre de 2020 i l’octubre de 2022. Observa l’acumulació de roques sobre el gel.',
          'Vuelos de dron de septiembre de 2020 y octubre de 2022. Observa las rocas acumuladas sobre el hielo.',
          'Drone flights in September 2020 and October 2022. Look for the debris that has accumulated on the ice.'),
        credits:[['E. Izagirre et al. (2024) · Fig. 4','https://doi.org/10.1007/s42990-024-00149-z'],['CC BY 4.0',cc4]]},
      11:{file:'inferns',years:[2016,2022],ratio:'5/4',
        note:t('El 2018 la neu amagava bona part dels blocs que es veuen el 2016 i el 2022. Canvia l’any per veure l’efecte de la neu.',
          'En 2018 la nieve ocultaba buena parte de los bloques visibles en 2016 y 2022. Cambia el año para ver el efecto de la nieve.',
          'In 2018 snow hid much of the debris visible in 2016 and 2022. Switch years to see the effect of snow.'),
        credits:[['L. Cancer-Pomar et al. (2023) · Fig. 23','https://doi.org/10.3390/geosciences13020040'],['CC BY 4.0',cc4]]}
    };
    archivePairs[5]={file:'taillon',years:[2006,2013],ratio:'4/3',
      note:t('Fixa’t en la paret que separa els dos replans. Les fotografies són de l’agost del 2006 i el setembre del 2013.',
        'Observa la pared que separa los dos escalones. Las fotos son de agosto de 2006 y septiembre de 2013.',
        'Find the cliff between the two ledges. The pictures were taken in August 2006 and September 2013.'),
      credits:[['2006 · Tigerente','https://commons.wikimedia.org/wiki/File:Pic_du_Taillon_Pyrenees_20060821b.jpg'],
        ['CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'],
        ['2013 · Jesús Alba Svitil','https://commons.wikimedia.org/wiki/File:Glaciar_de_Taill%C3%B3n.jpg'],
        ['CC BY-SA 3.0','https://creativecommons.org/licenses/by-sa/3.0/']]};
    const aerialCredit=fr=>fr
      ? [['IGN France · BD ORTHO®','https://remonterletemps.ign.fr/'],['BD ORTHO® Historique','https://www.data.gouv.fr/datasets/bd-ortho-r-historique'],['Licence Ouverte 2.0','https://www.etalab.gouv.fr/licence-ouverte-open-licence/']]
      : [['IGN España · AMS 1956–1957 / PNOA 2024 · SCNE','https://pnoa.ign.es/pnoa-imagen/visualizadores-y-servicios-web'],['CC BY 4.0 · scne.es','https://www.ign.es/web/ign/portal/politica-datos']];
    const erhin='https://www.miteco.gob.es/content/dam/miteco/es/agua/publicaciones/Libro%20ERHIN_tcm30-215000.pdf#page=';
    const moraineURL='https://www.miteco.gob.es/content/dam/miteco/es/agua/temas/evaluacion-de-los-recursos-hidricos/LOS_GLACIARES_ESPANOLES_EVOLUCION_tcm30-215200.pdf#page=11';
    const outlinesURL='https://www.miteco.gob.es/content/dam/miteco/es/biodiversidad/temas/ecosistemas-y-conectividad/01rocososyglaciares_2_metodossuperficie_tcm30-506032.pdf#page=35';
    const layerSources={
      2000:['GLIMS · 2000','https://doi.org/10.7265/N5V98602'],
      2011:['RGI 6.0 · 2011','https://doi.org/10.7265/N5-RGI-60'],
      2023:['CryoPyr · 2023 · CC BY 4.0','https://doi.org/10.5281/zenodo.24463239']
    };
    const records={
      0:[[136,110,81,64],236,'9.3'],
      1:[[10+40,9+35,6+30,4+28],235,'5.2 A + B'],
      3:[[75,65,43+8,28+5],236,'9.2 A + B'],
      6:[[24,22,16,9],141,'7.1'],
      9:[[35,30,11,10],236,'9.5']
    };
    return {stories,assets,article,cc4,mp,archivePairs,aerialCredit,erhin,moraineURL,outlinesURL,layerSources,records,boxes,contexts,arcs,marbore,ossoue1850,source,cc};
  };
  window.gelMemoria = function (ctx) {
    const {root,cryo,glaciers,items,massNames,t,fmt}=ctx;
    root.classList.add('gm');
    function sources(parent,title) {
      const details=el(parent,'details','gm-sources');
      const heading=el(details,'summary','',title);
      icon(heading,'M5 4H16L20 8V20H5Z M15 4V9H20 M9 12H16 M9 16H14',17);
      return details;
    }
    const lost=items.filter(v=>v[5]!=null);
    const byId=new Map(items.map(row=>[row[0],row]));
    const menu=el(root,'div','gm-mode');
    const tabs=new Map(), extra=new Map();
    const subnav=el(root,'div','gm-secondary');
    const subButtons=new Map();
    function secondaryMenu(key,a,b,labels){
      const row=el(subnav,'div','gm-choices');
      row.setAttribute('role','group');
      row.setAttribute('aria-label',key);
      row.hidden=true;
      for(const [i,dest] of [a,b].entries()){
        const next=button(row,labels[i],()=>activate(dest));
        next.dataset.history=dest;
        subButtons.set(dest,next);
      }
      return row;
    }
    const sides=secondaryMenu(t('Vessant','Vertiente','Side of the range'),'1850','sud',[
      t('Pirineu francès','Pirineo francés','French Pyrenees'),t('Pirineu espanyol','Pirineo español','Spanish Pyrenees')]);
    const eras=secondaryMenu('Maladeta','sector','maladeta',[
      t('Fotos i mapa','Fotos y mapa','Photos and map'),t('Evolució','Evolución','Changes')+' 1820–1999']);
    const overview=inventory(root);
    const guide=overview.querySelector('.gm-guide');
    guide.addEventListener('toggle',()=>{if(viewed==='sud')ctx.changed()});
    overview.hidden=true;
    const available=[
      ['sector',t('Casos d’estudi','Casos de estudio','Case studies')],
      ['fotos',t('Arxiu','Archivo','Archive'),'gelFotos'],
      ['1850',t('Mapa ≈1850','Mapa ≈1850','Map ≈1850'),'gel1850'],
      ['temps',t('Extincions','Extinciones','Extinctions')]
    ];
    let viewed='sector',nonce=0;
    const picker=root.closest('#explora-gel').querySelector('.gx-head select');
    menu.setAttribute('role','group');
    menu.setAttribute('aria-label',t('Història','Historia','History'));
    for(const [key,text,module] of available){
      const b=button(menu,text,()=>activate(key));
      b.dataset.mode=key;
      tabs.set(key,b);
      if(module){
        const box=el(root,'div','gm-tool');
        box.hidden=true;
        extra.set(key,{box,module});
      }
    }
    for(const [key,module] of [['sud','gelSud'],['maladeta','gelMaladeta']]){
      const box=el(root,'div','gm-tool');
      box.hidden=true;
      extra.set(key,{box,module});
    }
    const isCase=()=>viewed==='sector'||viewed==='maladeta';
    function navigation(){
      const tab=viewed==='sud'?'1850':isCase()?'sector':viewed;
      for(const [key,b] of tabs)b.setAttribute('aria-pressed',String(key===tab));
      for(const [key,b] of subButtons)b.setAttribute('aria-pressed',String(key===viewed));
      sides.hidden=tab!=='1850';
      eras.hidden=tab!=='sector'||index!==3;
      subnav.hidden=sides.hidden&&eras.hidden;
      overview.hidden=viewed!=='sud';
      if(!root.hidden)picker.hidden=!isCase();
    }
    // Recompte dels dibuixos, separat de les geometries amb llicència oberta.
    function inventory(container){
      const recap=el(container,'div','gm-south');
      const thesis='https://theses.hal.science/tel-01540865/document';
      // La versió de HAL té nou pàgines abans de la numeració impresa.
      const page=n=>thesis+'#page='+(n+9);
      const names=[t('Balaitús i Infiernos','Balaitús e Infiernos','Balaïtous and Infiernos'),t('Vinyamala','Vignemale','Vignemale'),
        t('Gavarnie i Mont Perdut','Gavarnie y Monte Perdido','Gavarnie and Monte Perdido'),t('Pic Long i la Múnia','Pic Long y La Munia','Pic Long and La Munia'),
        t('Posets i Perdiguero','Posets y Perdiguero','Posets and Perdiguero'),t('Aneto i Maladeta','Aneto y Maladeta','Aneto and Maladeta')];
      const counts=[[7,6],[3,4],[9,20],[1,9],[11,20],[16,0]];
      const totals=[0,1].map(k=>counts.reduce((sum,c)=>sum+c[k],0));
      const heading=el(recap,'div','gm-south-caption');
      el(heading,'strong','',totals[0]+' '+t('contorns identificats','contornos identificados','outlines identified'));
      el(heading,'span','',t('Sis sectors · cap al 1850','Seis sectores · hacia 1850','Six sectors · around 1850'));
      const note=el(recap,'p');
      note.append(t('Hem comptat els contorns del vessant espanyol a la tesi de ','Hemos contado los contornos de la vertiente española en la tesis de ','We counted the outlines on the Spanish side in the thesis by '));
      link(note,'Renaud Marti (2016) · fig. 1.2',page(152));
      note.append(t('. A sota pots comparar dos límits de la Maladeta i Alba.','. Debajo puedes comparar dos límites de la Maladeta y Alba.','. The map below compares two outlines of Maladeta and Alba.'));
      const maps=el(recap,'details','gm-guide');
      const title=el(maps,'summary');
      el(title,'span','',t('Mapes originals per sector','Mapas originales por sector','Original maps by sector'));
      el(title,'small','','PDF');
      el(maps,'p','gm-guide-note',t(
        'Els enllaços obren la tesi de Marti (13 MB). Si el lector no salta al mapa, busca la figura o el número imprès al peu de pàgina.',
        'Los enlaces abren la tesis de Marti (13 MB). Si el lector no salta al mapa, busca la figura o el número impreso al pie de página.',
        'The links open Marti’s thesis (13 MB). If your reader opens the wrong page, look for the figure or the printed page number.'));
      // El Pic Long i la Múnia i els Posets i el Perdiguero es veuen als requadres 4 i 5
      // del mapa de conjunt. La figura 1.7 correspon al Néouvielle i al Pays Bâché.
      const panel=t('Requadre','Recuadro','Panel');
      const refs=[
        [[154,'1.4',t('Balaitús','Balaitús','Balaïtous')],[155,'1.5','Infiernos']],
        [[155,'1.6']], [[156,'1.8']], [[152,'1.2',panel+' 4']], [[152,'1.2',panel+' 5']], [[157,'1.9']]
      ];
      const list=el(maps,'ol','gm-guide-list');
      names.forEach((name,i)=>{
        const entry=el(list,'li');
        const h=el(entry,'div','gm-guide-name');
        el(h,'span','',i+1).setAttribute('aria-hidden','true');
        el(h,'strong','',name);
        const n=counts[i][0];
        el(h,'small','',n+' '+(n===1?t('contorn','contorno','outline'):t('contorns','contornos','outlines')));
        const links=el(entry,'div','gm-guide-links');
        for(const [printed,fig,label=t('Obre el mapa','Abrir el mapa','Open map')] of refs[i]){
          const a=link(links,'',page(printed));
          const caption='Fig. '+fig+' · '+t('p.','pág.','p.')+' '+printed;
          el(a,'span','',label);
          el(a,'span','',caption);
          a.setAttribute('aria-label',[label,name,caption,'PDF',t('pestanya nova','pestaña nueva','new tab')].join(' · '));
          icon(a,'M6 18L18 6M7 6H18V17',16);
        }
      });
      const info=el(recap,'details');
      el(info,'summary','',t('Recompte i mètode','Recuento y método','Counts and method'));
      const table=el(info,'table');
      const head=el(el(table,'thead'),'tr');
      for(const col of [t('Sector','Sector','Sector'),t('Espanya','España','Spain'),t('França','Francia','France')])el(head,'th','',col).scope='col';
      const body=el(table,'tbody');
      function row(group,name,values){
        const tr=el(group,'tr');
        el(tr,'th','',name).scope='row';
        for(const count of values)el(tr,'td','',count);
      }
      names.forEach((name,i)=>row(body,name,counts[i]));
      row(el(table,'tfoot'),'Total',totals);
      el(info,'p','',t(
        'Els sis mapes contenen 106 traçats. La tesi descriu 109 glaceres al conjunt del Pirineu i situa el Besiberri i el Mont Valier sense detallar-ne els límits. Al quart sector comptem un traçat just sota el marc. Una glacera antiga pot correspondre a diverses masses de gel actuals.',
        'Los seis mapas contienen 106 trazados. La tesis describe 109 glaciares en el conjunto del Pirineo y sitúa el Besiberri y el Mont Valier sin detallar sus límites. En el cuarto sector contamos un trazado justo bajo el marco. Un glaciar antiguo puede corresponder a varias masas de hielo actuales.',
        'The six maps show 106 outlines. The thesis describes 109 glaciers across the Pyrenees and locates Besiberri and Mont Valier without detailed outlines. In panel four we counted one outline just below the frame. A former glacier may correspond to several present-day ice bodies.'));
      const method=el(info,'p');
      method.append(t('Per situar els mapes hem utilitzat 30 contorns del 2011 de l’','Para situar los mapas hemos utilizado 30 contornos de 2011 del ','We aligned the maps using 30 outlines from 2011 in '));
      link(method,'RGI 6.0','https://rgidata.org/user_guide/regions/rgi11.html#additional-information');
      method.append(t('. Hem comprovat a quin costat queda la major part de cada traçat amb la frontera de l’','. Hemos comprobado en qué lado queda la mayor parte de cada trazado con la frontera del ','. We assigned each outline to the country containing most of its area, checking the border against '));
      link(method,'IGN','https://www.ign.es/wfs-inspire/unidades-administrativas?SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0');
      method.append(t(' i els ',' y los ',' and '));
      link(method,t('límits municipals francesos','límites municipales franceses','French municipal boundaries'),'https://geo.api.gouv.fr/decoupage-administratif/communes');
      method.append('.');
      const limits=el(info,'p');
      limits.append(t('Aquest recompte propi i els 93 contorns francesos de ','Este recuento propio y los 93 contornos franceses de ','Our count and the 93 French outlines from '));
      link(limits,'Mourey et al. (2026)','https://doi.org/10.1038/s41597-026-09097-9');
      limits.append(t(' fan servir criteris diferents i no es poden sumar. Per als traçats de la tesi, consulta la figura original.',' usan criterios diferentes y no se pueden sumar. Para los trazados de la tesis, consulta la figura original.',' use different criteria and should not be added together. See the original thesis for the outlines.'));
      const data=el(info,'div','gx-links');
      for(const [label,file] of [[t('Recompte','Recuento','Counts'),'recompte-per-sector'],[t('Ajust del 2011','Ajuste de 2011','2011 alignment'),'control-grafic-2011']]){
        ctx.link(data,label+' · CSV','dades/gel-historia/'+file+'.csv').download=file+'.csv';
      }
      link(data,t('Inventari transfronterer','Inventario transfronterizo','Cross-border inventory')+' · IUGG 2015','https://hal.science/hal-01198720/file/Poster_RGI_Pyr.pdf#page=2');
      return recap;
    }
    const openedMaps=[];
    const baseCredit=fr=>window.credit?.(fr?'bdortho':'pnoa')||
      (fr?'<a href="https://geoservices.ign.fr/bdortho">© IGN France · BD ORTHO</a>':'<a href="https://www.scne.es/">PNOA · CC BY 4.0 scne.es</a>');
    function background(map,fr,error) {
      const tiles=L.tileLayer(fr?aerialFR:aerialES,{
        maxZoom:18,updateWhenIdle:true,keepBuffer:1,
        attribution:baseCredit(fr)
      });
      error.hidden=true;
      tiles.on('tileerror',()=>{if(map.hasLayer(tiles))error.hidden=false;});
      tiles.on('load',()=>{
        if(map.hasLayer(tiles)&&!tiles.getContainer()?.querySelector('img:not(.leaflet-tile-loaded)'))error.hidden=true;
      });
      return tiles.addTo(map);
    }
    function makeMap(container,label,fr) {
      container.setAttribute('role','region');
      container.setAttribute('aria-label',label);
      if(!window.L) {
        el(container,'span','',t('Mapa no disponible','Mapa no disponible','Map unavailable'));
        return null;
      }
      const map=L.map(container,{scrollWheelZoom:false,zoomSnap:.25,maxZoom:18});
      if(window.mapaDosDits) window.mapaDosDits(map);
      const error=el(container,'div','gm-error',t('Ortofoto incompleta','Ortofoto incompleta','Incomplete aerial imagery'));
      const tiles=background(map,fr,error);
      L.control.scale({imperial:false,maxWidth:70}).addTo(map);
      openedMaps.push(map);
      return {map,tiles,error,fr};
    }
    // Sectors del comparador. El relat prové de la fitxa OPCC del sector,
    // excepte el despreniment de Gabiétous (Izagirre et al., 2024).
    const {stories,assets,article,cc4,mp,archivePairs,aerialCredit,erhin,moraineURL,outlinesURL,layerSources,records}=window.gelArxiu(t);
    function cite(parent,refs){
      const p=el(parent,'p','gm-source');
      refs.forEach(([label,url],k)=>{
        if(k)p.append(' · ');
        if(url)link(p,label,url);
        else p.append(label);
      });
    }
    function posets(parent,west){
      const figure=el(parent,'figure','gm-print');
      const img=el(figure,'img');
      img.alt=west?t('Cresta de les Espases des del Posets','Cresta de las Espadas desde el Posets','Las Espadas ridge from Posets'):
        t('Cim i glacera del Posets','Cima y glaciar del Posets','Posets summit and glacier');
      img.loading='lazy';
      img.src=assets+'posets-'+(west?'espades':'est')+'-1904-1914.webp';
      const fig=el(figure,'figcaption','gm-source',img.alt+' · 1904–1914. ');
      link(fig,'Juli Soler i Santaló · AFCEC '+(west?'0575':'0585bis'),west?
        'https://commons.wikimedia.org/wiki/File:Des_del_Posets_vista_cap_al_pic_d%27Espadas,_cims_nevats_i_amb_boira_(AFCEC_SOLER_D_0575).jpeg':
        'https://commons.wikimedia.org/wiki/File:Cim_i_glacera_del_Posets_(AFCEC_SOLER_D_0585bis).jpeg');
      fig.append(' · '+t('Domini públic','Dominio público','Public domain'));
      if(west)fig.append('. '+t('La neu amaga el límit del gel.','La nieve oculta el límite del hielo.','Snow hides the ice margin.'));
    }
    const {sites,first,second,rgi,limitsVol}=ctx;
    const cover=el(root,'div','gm-cover');
    const bar=el(cover,'div','gm-bar');
    const ident=el(bar,'div','gm-ident');
    const massif=el(ident,'small');
    const title=el(ident,'h2');
    title.setAttribute('aria-live','polite');
    const browse=el(bar,'div','gm-browse');
    let index=ctx.index,historyMap,mode='archive',middle=false;
    const step=dir=>ctx.select((index+sites.length+dir)%sites.length);
    function arrow(dir,label,d){
      const a=button(browse,'',()=>step(dir));
      icon(a,d,21);a.setAttribute('aria-label',label);a.title=label;
    }
    arrow(-1,t('Sector anterior','Sector anterior','Previous sector'),'M15 5L8 12 15 19');
    const count=el(browse,'span');
    arrow(1,t('Sector següent','Sector siguiente','Next sector'),'M9 5L16 12 9 19');
    const story=el(cover,'p','gm-story');
    const intro=el(root,'div','gm-grid gm-main');
    const frame=el(intro,'div','gm-block');
    const frameHead=el(frame,'div','gm-tools');
    const label=el(frameHead,'h3');
    const flip=button(frameHead,'',()=>{mode=mode==='archive'?'flight':'archive';setPhoto()});
    const viewer=el(frame,'div','gm-viewer');
    const photo=el(viewer,'div','gm-photo');
    const now=el(photo,'img'),old=el(photo,'img','gm-old');
    const rule=el(photo,'div','gm-rule');
    rule.setAttribute('aria-hidden','true');
    icon(el(rule,'span'),'M8 7L3 12 8 17 M16 7L21 12 16 17 M12 4V20',24);
    const leftYear=el(photo,'span','gm-before');
    const rightYear=el(photo,'span','gm-after');
    const wipe=el(photo,'input','gm-wipe');
    wipe.type='range';wipe.min=0;wipe.max=100;wipe.value=50;
    const buttons=el(viewer,'div','gm-line gm-dates');
    buttons.setAttribute('role','group');
    buttons.setAttribute('aria-label',t('Vista de les fotografies','Vista de las fotografías','Photo view'));
    const before=button(buttons,'',()=>slide(100));
    const both=button(buttons,t('Comparació','Comparación','Comparison'),()=>slide(50));
    const after=button(buttons,'',()=>slide(0));
    const zoom=button(buttons,'',()=>{if(enlarged)closeZoom();else openZoom()});
    const enlarge=t('Amplia la comparació','Ampliar la comparación','Enlarge comparison');
    zoom.setAttribute('aria-label',enlarge);
    zoom.title=enlarge;
    icon(zoom,'M3 9V3H9 M15 3H21V9 M3 15V21H9 M21 15V21H15 M3 3L9 9 M15 15L21 21',18);
    // El mateix control conserva el valor i la navegació amb teclat quan s’amplia.
    const dialog=el(root,'dialog','gm-dialog');
    const dialogHeader=el(dialog,'div','gm-tools');
    const dialogName=el(dialogHeader,'strong');
    button(dialogHeader,t('Tanca','Cerrar','Close'),()=>closeZoom());
    const enlargedCredit=el(dialog,'div','gm-credit');
    let enlarged=false;
    function openZoom(){
      dialogName.textContent=title.textContent+' · '+label.textContent;
      dialog.setAttribute('aria-label',dialogName.textContent);
      dialog.insertBefore(viewer,enlargedCredit);
      enlarged=true;zoom.hidden=true;
      dialog.showModal();wipe.focus({preventScroll:true});
    }
    function closeZoom(){if(dialog.open)dialog.close()}
    dialog.onclose=()=>{
      enlarged=false;zoom.hidden=false;frame.insertBefore(viewer,midButton);
      if(!root.hidden)zoom.focus({preventScroll:true});
    };
    dialog.onclick=e=>{if(e.target===dialog)closeZoom()};
    if(!dialog.showModal)zoom.hidden=true;
    const midButton=button(frame,'',()=>{middle=!middle;setPhoto()});
    midButton.classList.add('gm-mid');
    const note=el(frame,'p','gm-detail');
    const archive=sources(frame,t('Imatges i autoria','Imágenes y autoría','Images and credits'));
    const creditBody=el(archive,'div');
    const loadError=el(frame,'p','gm-source',t('No s’ha pogut obrir la imatge. Pots consultar el mapa i les fonts.','No se ha podido abrir la imagen. Puedes consultar el mapa y las fuentes.','Image unavailable. The map and sources are still available.'));
    loadError.setAttribute('role','status');
    function slide(value){
      wipe.value=String(value);
      before.setAttribute('aria-pressed',String(+value===100));
      both.setAttribute('aria-pressed',String(+value>0 && +value<100));
      after.setAttribute('aria-pressed',String(+value===0));
      rule.hidden=+value===0||+value===100;
      leftYear.hidden=+value<30;rightYear.hidden=+value>70;
      photo.style.setProperty('--pos',wipe.value+'%');
      wipe.setAttribute('aria-valuetext',before.textContent+' · '+wipe.value+'\u00a0%, '+after.textContent+' · '+(100-Number(wipe.value))+'\u00a0%');
    }
    wipe.oninput=()=>slide(wipe.value);
    function setPhoto(){
      const [name,c]=sites[index],fr=c==='FR';
      const set=archivePairs[index],pair=mode==='archive'&&set;
      const flight=t('Ortofotos','Ortofotos','Aerial photos');
      const ground=index===4?t('Dron','Dron','Drone'):t('Fotografies','Fotografías','Photographs');
      label.textContent=pair?ground:flight;
      flip.textContent=pair?flight:ground;flip.hidden=!set;
      const years=pair?[index===11&&middle?2018:pair.years[0],pair.years[1]]:
        (fr?['1950–65',t('IGN recent','IGN reciente','Latest IGN')]:['1956–57','2024']);
      const alt=name+' · '+label.textContent+' · ';
      photo.style.setProperty('--ratio',pair?pair.ratio:'3/2');
      photo.classList.toggle('gm-archive',!!pair);
      loadError.hidden=true;
      for(const [k,img] of [old,now].entries()){
        img.alt=alt+years[k];
        img.onerror=()=>{loadError.hidden=false};
        img.src=assets+(pair?pair.file+'-'+years[k]:'vol-'+index+'-'+k)+'.webp';
      }
      before.textContent=leftYear.textContent=years[0];
      after.textContent=rightYear.textContent=years[1];
      wipe.setAttribute('aria-label',t('Compara','Compara','Compare')+' · '+alt+years.join(' / '));
      midButton.hidden=!(pair&&index===11);
      midButton.textContent=middle?t('Torna al 2016','Volver a 2016','Back to 2016'):t('Compara el 2018 amb el 2022','Compara 2018 con 2022','Compare 2018 with 2022');
      note.textContent=pair?pair.note:t('El nord és a dalt. La neu de cada vol pot amagar part del gel.','El norte está arriba. La nieve de cada vuelo puede ocultar parte del hielo.','North is up. Seasonal snow can hide ice in either image.');
      const refs=pair?pair.credits:aerialCredit(fr);
      creditBody.replaceChildren();enlargedCredit.replaceChildren();
      cite(creditBody,refs);cite(enlargedCredit,refs);
      el(creditBody,'p','gm-source',pair?
        t('Retalls o còpies redimensionades amb les llicències indicades. Els angles i les dates difereixen. No s’hi poden mesurar distàncies.',
          'Recortes o copias redimensionadas con las licencias indicadas. Los ángulos y las fechas difieren. No permiten medir distancias.',
          'Cropped or resized under the licences shown. Viewpoints and dates differ. Do not measure distances from these images.'):
        t('Mateix enquadrament als dos vols. Còpies del 2 de gener de 2027.',
          'Mismo encuadre en ambos vuelos. Copias del 2 de enero de 2027.',
          'Both flights cover the same area. Copies from 2 January 2027.'));
      if(!pair&&fr)el(creditBody,'p','gm-source',t('El mosaic recent de França combina vols de diferents dates.','El mosaico reciente de Francia combina vuelos de distintas fechas.','The recent French mosaic combines flights from different dates.'));
      slide(50);
    }
    const peg=el(intro,'div','gm-block');
    const mapHead=el(peg,'div','gm-tools');
    el(mapHead,'h3','',t('Límits del gel','Límites del hielo','Ice margins'));
    const centre=button(mapHead,t('Centra','Centrar','Recenter'),()=>historyMap?.reset());
    icon(centre,'M12 2V7 M12 17V22 M2 12H7 M17 12H22 M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12',17);
    let mapBox=el(peg,'div','gm-map gm-history'),watch;
    const toggles=el(peg,'div','gm-line gm-layers');
    const detail=el(peg,'p','gm-detail');
    const method=sources(peg,t('Fonts i precisió del traçat','Fuentes y precisión del trazado','Sources and outline accuracy'));
    const methodBody=el(method,'div');
    const trail=el(root,'div','gm-trail');
    const actions=el(trail,'div','gm-line');
    const origin=el(trail,'p','gm-source gm-origin');
    const docs=el(trail,'div','gm-docs');
    // Només els trams de morrena visibles i la línia oberta del circ de Marboré.
    // Les línies històriques es guarden en ordre [lat, lon]. Ni àrees ni interpolació.
    function showMap(i){
      if(historyMap){
        watch?.unobserve(mapBox);
        historyMap.map.remove();
        historyMap=null;
        // La navegació tàctil instal·la gestors al contenidor de cada mapa.
        const fresh=document.createElement('div');
        fresh.className='gm-map gm-history';
        mapBox.replaceWith(fresh);mapBox=fresh;
        watch?.observe(mapBox);
      }
      mapBox.replaceChildren();toggles.replaceChildren();methodBody.replaceChildren();method.open=false;
      const name=sites[i][0],fr=sites[i][1]==='FR',recent=cryo[i];
      const moraines=arcs[i];
      const refs=[];
      const lines=[];
      const add=(name,sub,points,color,dash='',open=false)=>lines.push({name,sub,points,color,dash,open});
      let caution='';
      if(moraines){
        add(t('Morrenes','Morrenas','Moraines'),t('PEG','PEH','LIA'),moraines,'#ffda68','8 5',true);
        refs.push(['ERHIN · MITECO · p. 11',moraineURL]);
        caution=t('En groc, trams visibles de les morrenes de la Petita Edat del Gel. La posició pot variar desenes de metres.',
          'En amarillo, tramos visibles de las morrenas de la Pequeña Edad de Hielo. La posición puede variar decenas de metros.',
          'Yellow lines show visible sections of Little Ice Age moraines. Positions may be off by tens of metres.');
        if(i===3)caution+=' '+t('La morrena abraça tot el conjunt. Des del 2000 es mostra el sector oriental.',
          'La morrena abarca el conjunto. Desde 2000 se muestra el sector oriental.','The moraine spans both parts. From 2000 only the eastern part is shown.');
        el(methodBody,'p','gm-source',t('Digitalització pròpia dels arcs visibles, sense tancar els buits ni atribuir-hi un any exacte. No permeten calcular superfícies ni distàncies de retrocés.',
          'Digitalización propia de los arcos visibles, sin cerrar los huecos ni asignarles un año exacto. No permiten calcular superficies ni distancias de retroceso.',
          'We traced visible moraine arcs, leaving gaps open and assigning no exact year. These lines cannot be used to calculate area or retreat distances.'));
      }
      if(i===1){
        add('1874','Marboré',marbore,'#ffda68','8 5',true);
        refs.push(['F. Schrader (1874) · J. I. López-Moreno et al. (2016) · Fig. 1',article(10,681,2016,4)],['CC BY 3.0',cc]);
        caution=t('El traçat del 1874 inclou el gel del Cilindre i del Marboré. A l’est hi ha un tram ocult al mapa original. Els contorns moderns només mostren el Mont Perdut.',
          'El trazado de 1874 incluye el hielo del Cilindro y Marboré. Un tramo al este queda oculto en el original. Los contornos modernos solo muestran el Monte Perdido.',
          'The 1874 outline includes ice at Cilindro and Marboré. An eastern section is obscured on the original map. Modern outlines show only Monte Perdido.');
      }
      if(i===2){
        add('≈1850',fmt(112.6)+' ± 10\u00a0ha',ossoue1850,'#ffda68','8 5');
        refs.push(['R. Marti et al. (2015) · Fig. 6–7',source+11],['CC BY 3.0',cc]);
        caution=t('El traçat del 1850 és aproximat. El marge de ±10\u00a0ha correspon a la superfície total reconstruïda.',
          'El trazado de 1850 es aproximado. El margen de ±10\u00a0ha corresponde a la superficie total reconstruida.',
          'The 1850 outline is approximate. The ±10\u00a0ha uncertainty applies to the reconstructed total area.');
      }
      if(i===3)refs.push(['ERHIN · Maladeta (1956)','https://www.miteco.gob.es/content/dam/miteco/es/agua/temas/evaluacion-de-los-recursos-hidricos/evolucion-superficie-maladeta-ortofotos_tcm30-539458.pdf']);
      if(i===0||i===3)refs.push(['Pérez-Alberti (2019) · Fig. I.7–8',outlinesURL]);
      for(const row of limitsVol[i]||[])add(String(row.year),'≈\u00a0'+row.source.split(' · ')[0],row.rings.map(ring),row.year>1970?'#abf078':'#ff9b43','6 4');
      for(const [year,db,ids,color,dash] of [[2000,glaciers,first[i],'#fff4b4','4 4'],[2011,rgi,second[i],'#59eafb','2 5']]){
        if(!ids.length)continue;
        refs.push(layerSources[year]);
        add(String(year),fmt(ids.reduce((n,id)=>n+db[id][1]*100,0))+'\u00a0ha',ids.map(id=>db[id][2].map(ring)),color,dash);
      }
      if(recent){
        add('2023',fmt(recent[1])+'\u00a0ha',recent[4].map(p=>p.map(ring)),'#ff79be');
        refs.push(layerSources[2023]);
      }else caution=t('El darrer límit disponible és del 2011. L’absència d’un perímetre a CryoPyr el 2023 no implica que el gel hagi desaparegut.',
        'El último límite disponible es de 2011. Que no figure en CryoPyr en 2023 no implica que el hielo haya desaparecido.',
        'The latest available outline is from 2011. Absence from the 2023 CryoPyr inventory does not imply the ice has disappeared.');
      lines.sort((a,b)=>(parseInt(a.name.replace('≈',''))||0)-(parseInt(b.name.replace('≈',''))||0));
      detail.textContent=caution||t('Activa els anys per superposar els límits. Cada inventari delimita el gel amb un mètode propi.',
        'Activa los años para superponer los límites. Cada inventario delimita el hielo con su propio método.',
        'Select years to overlay the outlines. Each inventory uses its own mapping method.');
      cite(methodBody,refs);
      el(methodBody,'p','gm-source',t('Els traçats històrics digitalitzats són orientatius. Els inventaris poden diferir en la data, el criteri i la precisió. La foto de fons és posterior als contorns antics.',
        'Los trazados históricos digitalizados son orientativos. Los inventarios pueden diferir en fecha, criterio y precisión. La foto de fondo es posterior a los trazados antiguos.',
        'Digitised historical lines are approximate. Inventory dates, methods and accuracy vary. The background image is more recent than the early outlines.'));
      cite(methodBody,aerialCredit(fr));
      centre.hidden=!window.L;
      if(!window.L){
        el(mapBox,'span','gm-error',t('Mapa no disponible','Mapa no disponible','Map unavailable'));
        for(const row of lines)el(toggles,'span','',row.name+' · '+row.sub);
        return;
      }
      const m=L.map(mapBox,{scrollWheelZoom:false,zoomSnap:.125,maxZoom:18,zoomAnimation:false,fadeAnimation:false});
      if(window.mapaDosDits)window.mapaDosDits(m);
      mapBox.setAttribute('role','region');mapBox.setAttribute('aria-label',name+' · '+mapHead.firstChild.textContent);
      const [s,w,n,e]=contexts[i]||boxes[i];
      const bbox=L.latLngBounds([s,w],[n,e]);
      const attribution=baseCredit(fr);
      const img=L.imageOverlay(assets+(contexts[i]?'circ-'+i:'vol-'+i+'-1')+'.webp',bbox,{attribution,pane:'tilePane',zIndex:4,interactive:false});
      let tiles=null,failed=false;
      const error=el(mapBox,'div','gm-error',t('Fons parcial','Fondo parcial','Partial background'));
      error.hidden=true;
      function backgroundIfNeeded(){
        if(tiles||!failed&&bbox.contains(m.getBounds()))return;
        tiles=background(m,fr,error);
      }
      img.on('error',()=>{failed=true;backgroundIfNeeded()});
      const all=L.latLngBounds([]);

      for(const row of lines){
        const {points,color,dash,open}=row;
        const path=open?L.polyline:L.polygon;
        const opts={interactive:false,dashArray:dash,fill:false,weight:2.6,smoothFactor:0.4};
        const halo=path(points,{...opts,color:'#041a30',weight:5,opacity:.84});
        const line=path(points,{...opts,color,fill:!open,fillOpacity:.11});
        all.extend(line.getBounds());
        const layer=L.layerGroup([halo,line]);
        const b=button(toggles,'',()=>{
          if(m.hasLayer(layer))m.removeLayer(layer);
          else layer.addTo(m);
          b.setAttribute('aria-pressed',String(m.hasLayer(layer)));
        });
        b.style.setProperty('--swatch',color);
        b.style.setProperty('--stroke',dash==='2 5'?'dotted':dash?'dashed':'solid');
        el(b,'strong','',row.name);el(b,'span','',row.sub);
        const visible=row===lines[0]||row===lines.at(-1);
        b.setAttribute('aria-pressed',String(visible));
        if(visible)layer.addTo(m);
      }
      toggles.style.setProperty('--cols',lines.length===2||lines.length===4?2:3);
      function reset(){
        m.invalidateSize({pan:false});
        m.fitBounds(all,{padding:[16,16],animate:false,maxZoom:17});
      }
      reset();
      img.addTo(m);
      m.on('moveend',()=>{backgroundIfNeeded();if(historyMap?.map===m&&viewed==='sector')ctx.changed()});
      backgroundIfNeeded();
      L.control.scale({imperial:false,maxWidth:70}).addTo(m);

      historyMap={map:m,reset};
    }
    const recentViews={
      7:['oulettes-2011','En rouge','Glacier_des_Oulettes_de_Gaube_IMGP0861.JPG','16.06.2011'],
      17:['petitvignemale-2011','En rouge','Glacier_du_Petit_Vignemale_IMGP0858.JPG','16.06.2011'],
      13:['munia-2023','Werdok32','GlacerMuniaCirqueTroumouse.jpg','26.07.2023']
    };
    function printSeries(i){
      docs.replaceChildren();
      if(records[i]){
        const [ha,page,code]=records[i];
        const panel=el(docs,'div','gm-series');
        const bar=el(panel,'div','gm-series-top');
        const heading=i===1?t('Superior i inferior','Superior e inferior','Upper and lower'):i===3?t('Oriental i occidental','Oriental y occidental','Eastern and western'):sites[i][0];
        el(bar,'h3','',heading+' · 1982–2007');
        const amount=100*(ha[0]-ha.at(-1))/ha[0];
        const delta=el(bar,'strong','','−'+fmt(+amount.toFixed(1))+'\u00a0%');
        delta.title=t('Canvi de superfície','Cambio de superficie','Area change');
        [1982,1993,2002,2007].forEach((year,k)=>{
          const row=el(panel,'div','gm-measure');
          el(row,'span','',year);
          const track=el(row,'span','gm-track');
          el(track,'span').style.width=100*ha[k]/ha[0]+'%';
          el(row,'b','',ha[k]+'\u00a0ha');
        });
        cite(panel,[[t('Superfície de gel','Superficie de hielo','Ice area')],['ERHIN · MITECO · '+code,erhin+page]]);
      }
      if(i===6){
        const print=el(docs,'div','gm-paper');posets(print,true);
        cite(print,[[t('Fotos de camp de 1982 i 1993','Fotos de campo de 1982 y 1993','1982 and 1993 field photos')+' · ERHIN',erhin+144]]);
      }
      if(recentViews[i]){
        const [file,author,url,date]=recentViews[i];
        const fig=el(docs,'figure','gm-print');
        const img=el(fig,'img');img.alt=sites[i][0]+' · '+date;img.loading='lazy';img.src=assets+file+'.webp';
        cite(el(fig,'figcaption'),[[img.alt],[author,'https://commons.wikimedia.org/wiki/File:'+url],['CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'],[t('Còpia reduïda','Copia reducida','Resized copy')]]);
      }
    }
    function update(i){
      index=i;
      for(const tool of extra.values())tool.update?.(i);
      if(viewed==='maladeta'&&i!==3){activate('sector');return}
      if(viewed!=='sector')return;
      navigation();
      middle=false;mode='archive';
      if(enlarged)closeZoom();
      root.dataset.sector=i;
      const entries=items.filter(row=>row[9]===i);
      title.textContent=sites[i][0];
      const group=massNames[entries[0][2]];
      massif.textContent=group===sites[i][0]?t('La memòria del gel','La memoria del hielo','Glaciers through time'):group;
      count.textContent=(i+1)+' / '+sites.length;
      story.textContent=stories[i];
      archive.open=false;
      setPhoto();showMap(i);printSeries(i);
      actions.replaceChildren();
      const yrs={0:'1926–2022',1:'1910–2019',3:'1876–2024',6:'1985–2024',9:'1986–2023',11:'2004–2023',13:'1895–2007'};
      const record=entries[0];
      const url=opcc+record[4]+'/';
      const opccLink=link(actions,(yrs[i]?t('Arxiu','Archivo','Archive')+' '+yrs[i]:t('Fitxa i fotos','Ficha y fotos','Record and photos'))+' · OPCC',url);
      icon(opccLink,'M5 19L19 5 M6 5H19V18',17);
      if([0,1,3,7].includes(i))button(actions,t('Més fotos','Más fotos','More photos'),()=>ctx.go('memoria',i,{h:'fotos',foto:i}));
      if(i===2)button(actions,t('La Maladeta en nou etapes','La Maladeta en nueve etapas','Maladeta in nine stages'),()=>ctx.go('memoria',3,{h:'maladeta'}));
      if(i===3)button(actions,t('Contorns i fronts històrics','Contornos y frentes históricos','Historical outlines and fronts'),()=>ctx.go('memoria',3,{h:'sud'}));
      button(actions,t('Viatge en el temps','Viaje en el tiempo','Time travel'),()=>ctx.go('viatge',i));
      const full=button(actions,t('Ortofotos i zoom','Ortofotos y zoom','Aerial viewer'),()=>ctx.jump(index));
      icon(full,'M16 16L21 21 M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10 M6 10H14 M10 6V14',18);
      origin.replaceChildren(t('Relat i arxiu de camp','Relato y archivo de campo','Field history and archive')+' · Jordi Camins / OPCC · ');
      for(const [j,row] of entries.entries()){
        if(j)origin.append(', ');
        link(origin,'#'+row[0],opcc+row[4]+'/');
      }
      if(i===4){origin.append(' · ');link(origin,'Izagirre et al. (2024)',archivePairs[i].credits[0][1])}
      origin.append('. '+t('Enllaços externs sense supervisió ni autorització de l’OPCC.','Enlaces externos sin supervisión ni autorización del OPCC.','External links are not supervised or authorised by the OPCC.'));
    }
    const section=el(root,'div','gm-lost');
    el(section,'h3','',t('On ha desaparegut el gel?','¿Dónde ha desaparecido el hielo?','Where has the ice disappeared?'));
    el(section,'p','gm-detail',t('Consulta els aparells que l’inventari de l’OPCC dona per extingits. La data indica la desaparició documentada o estimada.','Consulta los aparatos que el inventario del OPCC da por extinguidos. La fecha indica la desaparición documentada o estimada.','Browse the ice bodies listed as extinct in the OPCC inventory. Dates indicate reported or estimated disappearance.'));
    // Correspondència per topònim i sector. No s’atribueixen fragments sense una identificació unívoca.
    const mapped=new Map([[26,'Graues'],[54,'Pays Bache'],[84,'Punta Zarra'],[85,'Infierno E'],[87,'Infierno W']]
      .map(([id,name])=>[id,glaciers.find(g=>g[0]===name)])
      .filter(([id,g])=>g&&byId.get(id)?.[5]!=null));
    // Es compten les 51 entrades de l'inventari, incloses les dates imprecises.
    const timeline=el(section,'div','gm-counts');
    const steps=el(timeline,'div','gm-decades');
    const datesNote=el(timeline,'p','gm-detail');
    const resetDates=button(timeline,t('Totes les dècades','Todas las décadas','All decades'),()=>{decade='';render();ctx.changed()});
    // Centres de consulta per zona, triats amb els topònims dels cims (OSM)
    // i contrastats amb les fitxes de camp. No són fronts ni centroides del gel.
    const areas=[
      [42.618,.730,2],[42.637,.700,3,4],[42.631,.684,5,6],[42.620,.675,7,8],
      [42.626,.659,12],[42.640,.638,14],[42.655,.627,17,18],
      [42.687,.551,19],[42.698,.544,20,21,22],[42.699,.532,23],
      [42.692,.522,24],[42.689,.514,25],[42.700,.568,26],[42.700,.562,27],
      [42.702,.548,29],[42.704,.537,31,32,33],[42.713,.521,34],
      [42.656,.439,39,40],[42.647,.433,42,43,44],[42.627,.411,46],
      [42.704,.138,48],[42.713,.111,50],[42.835,.119,51],[42.837,.115,52],
      [42.799,.103,54],[42.679,.029,60],[42.688,.031,62],[42.697,.013,68],
      [42.690,-.045,73],[42.699,-.045,74],[42.698,-.061,76],[42.764,-.139,81,82],
      [42.779,-.262,84],[42.781,-.260,85],[42.785,-.261,87],
      [42.836,-.287,90],[42.832,-.288,91],[42.836,-.293,92,93]
    ];
    const overviewBox=el(section,'div','gel-atles gm-extent');
    const extent=el(overviewBox,'div','gx-map');
    const zoneButtons=el(overviewBox,'div','gm-places');
    extent.setAttribute('role','region');
    extent.setAttribute('aria-label',t('Zones de desaparició','Zonas de desaparición','Zones of ice loss'));
    const help=el(section,'p','gm-source',t(
      'Cada número compta els aparells de la zona. Toca’l per acostar-t’hi. La posició és orientativa i diverses fitxes poden compartir un indret.',
      'Cada número cuenta los aparatos de la zona. Tócalo para acercarte. La posición es orientativa y varias fichas pueden compartir un lugar.',
      'Each number counts ice bodies in the area. Tap to zoom in. Locations are approximate and several records can share a site.')+' ');
    link(help,'Jordi Camins · OPCC', 'https://criosfera.opcc-ctp.org/ca/');
    help.append(' · ');
    link(help,'© OpenStreetMap · ODbL','https://www.openstreetmap.org/copyright');
    help.append(' · ');
    ctx.link(help,'PNOA · IGN France · ICGC','#fonts-mapes');
    let general,markers,visible=[];
    function drawPoints(){
      if(!general)return;
      markers.clearLayers();
      const piles=[];
      for(const [lat,lon,...keys] of areas){
        const members=visible.filter(v=>keys.includes(v[0]));
        if(!members.length)continue;
        const center=L.latLng(lat,lon),pt=general.latLngToLayerPoint(center);
        const near=piles.find(p=>p.pt.distanceTo(pt)<43);
        if(near){near.rows.push(...members);near.points.push(center)}
        else piles.push({pt,points:[center],rows:members});
      }
      for(const {points,rows} of piles){
        const focus=rows.some(v=>v[0]===focusId);
        const label=rows.map(v=>v[1]+' · '+when(v)).join(', ');
        const bounds=L.latLngBounds(points);
        const marker=L.marker(points[0],{title:label,alt:label,icon:L.divIcon({
          className:'gm-pin'+(focus?' gm-current':''),html:String(rows.length),iconSize:[40,40]
        })}).addTo(markers);
        marker.getElement()?.setAttribute('aria-label',label);
        marker.on('click',()=>{
          if(points.length>1){
            general.fitBounds(bounds,{padding:[40,40],maxZoom:17,animate:false});
          }else{
            general.setView(points[0],Math.max(14,general.getZoom()),{animate:false});
            open(rows[0]);
          }
        });
      }
    }
    function frameAll(){
      if(!general||!visible.length)return;
      const coords=areas.filter(a=>visible.some(r=>a.slice(2).includes(r[0]))).map(a=>a.slice(0,2));
      general.invalidateSize({pan:false});
      general.fitBounds(coords,{maxZoom:14,padding:[29,29],animate:false});
      drawPoints();
    }
    function locate(id,zoom){
      zoneButtons.replaceChildren();
      if(!general)return;
      const [lat,lon,...ids]=areas.find(a=>a.slice(2).includes(id));
      for(const v of visible.filter(r=>ids.includes(r[0]))){
        const b=button(zoneButtons,v[1]+' · '+when(v),()=>open(v,true));
        b.setAttribute('aria-pressed',String(v[0]===id));
      }
      button(zoneButtons,t('Fitxa i fotos','Ficha y fotos','Record & photos'),()=>panel.scrollIntoView({block:'center'}));
      if(zoom)general.setView([lat,lon],14,{animate:false});
      drawPoints();
    }
    function plot(rows){
      visible=rows;
      overviewBox.hidden=!rows.length||!window.L||!window.fonsGel;
      if(overviewBox.hidden)return;
      if(!general){
        general=window.fonsGel({box:overviewBox,root:extent,add:el,button:ctx.button,t}).map;
        openedMaps.push(general);
        markers=L.layerGroup().addTo(general);
        general.on('zoomend',drawPoints);
        button(overviewBox.querySelector('.ga-bases'),t('Totes les zones','Todas las zonas','All zones'),frameAll);
      }
      frameAll();
    }
    const grid=el(section,'div','gm-grid');
    const choices=el(grid,'div','gm-block');
    const search=el(choices,'input','gm-search');
    search.type='search';
    search.placeholder=t('Cerca per nom o número','Busca por nombre o número','Search by name or number');
    search.setAttribute('aria-label',search.placeholder);
    const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
    const filters=el(choices,'div','gm-line gm-filters');
    const mountain=el(filters,'select');
    mountain.setAttribute('aria-label',t('Massís','Macizo','Massif'));
    mountain.add(new Option(t('Tots els massissos','Todos los macizos','All massifs'),''));
    massNames.forEach((name,m)=>{if(lost.some(v=>v[2]===m)) mountain.add(new Option(name,String(m)));});
    const only=el(filters,'label','gm-only');
    const check=el(only,'input');
    check.type='checkbox';
    el(only,'span','',t('Amb contorn GLIMS','Con contorno GLIMS','With GLIMS outline'));
    const counter=el(choices,'strong','gm-counter');
    counter.setAttribute('aria-live','polite');
    const list=el(choices,'div','gm-list');
    const panel=el(grid,'div','gm-block');
    panel.classList.add('gm-location');
    const headline=el(panel,'strong','gm-name');
    headline.setAttribute('aria-live','polite');
    const metainfo=el(panel,'div','gm-detail');
    const loc=el(panel,'div','gm-map gm-mini');
    const caption=el(panel,'p','gm-source');
    const links=el(panel,'div','gm-line');
    const print=el(panel,'div','gm-print-slot');
    const year=v=>+(String(v[5]).match(/\d{4}/)?.[0]||0);
    const when=v=>typeof v[5]==='number'?String(v[5]):v[0]===8?t('Ja el 2005','Ya en 2005','By 2005'):'≈'+year(v);
    let focusId=54, previous, mini, decade='';
    const decades=Array.from(new Set(lost.map(v=>Math.floor(year(v)/10)*10))).sort();
    const inDecade=(r,d)=>year(r)>=d&&year(r)<d+10;
    function drawYears(rows){
      const counts=decades.map(d=>rows.filter(r=>inDecade(r,d)));
      const peak=Math.max(1,...counts.map(group=>group.length));
      const n=rows.filter(v=>typeof v[5]!=='number').length;
      datesNote.textContent=t('Any indicat a la fitxa o, en color ambre, data aproximada o límit.','Año indicado en la ficha o, en ámbar, fecha aproximada o límite.','Reported year or, in amber, approximate date or upper bound.')+' '+n+' / '+rows.length+t(' amb data imprecisa.',' con fecha imprecisa.',' with imprecise dates.');
      steps.replaceChildren();
      counts.forEach((group,i)=>{
        const uncertain=group.filter(r=>typeof r[5]!=='number').length;
        const d=decades[i],range=d+'–'+Math.min(2024,d+9);
        const b=button(steps,'',()=>{decade=d===decade?'':d;render();ctx.changed();steps.children[i].focus({preventScroll:true})});
        b.disabled=!group.length;
        b.setAttribute('aria-pressed',String(decade===d));
        b.setAttribute('aria-label',range+' · '+group.length+t(' extincions, ',' extinciones, ',' disappearances, ')+uncertain+t(' amb data imprecisa',' con fecha imprecisa',' with imprecise dates'));
        el(b,'strong','',group.length);
        const bar=el(b,'span','gm-stick');
        for(const count of [uncertain,group.length-uncertain]){
          const part=el(bar,'i');part.style.height=(100*count/peak)+'%';
        }
        el(b,'span','',widthLabel(d));
      });
      resetDates.setAttribute('aria-pressed',String(decade===''));
    }
    function widthLabel(d){
      return d+'–'+String(Math.min(d+9,2024)).slice(-2);
    }
    function open(row,scroll=false){
      const [id,name,m,region,slug,,area]=row;
      focusId=id;
      locate(id,scroll);
      for(const b of list.children) b.setAttribute('aria-pressed',String(Number(b.value)===id));
      headline.replaceChildren();
      el(headline,'span','',name);
      el(headline,'b','',when(row));
      metainfo.textContent=massNames[m]+' · '+region+(area!=null?' · '+t('Petita Edat de Gel','Pequeña Edad de Hielo','Little Ice Age')+' ≈\u00a0'+fmt(area)+'\u00a0ha':'');
      const data=mapped.get(id);
      loc.hidden=!data;
      caption.replaceChildren();
      if(data){
        const fr=id===26||id===54;
        if(!mini)mini=makeMap(loc,t('Perímetre històric','Perímetro histórico','Historical outline'),fr);
        if(mini){
          const {map,tiles}=mini;
          map.invalidateSize({pan:false});
          if(previous)map.removeLayer(previous);
          const switchBase=mini.fr!==fr;
          if(switchBase)map.removeLayer(tiles);
          previous=L.polygon(data[2].map(ring),{color:'#ffd56e',weight:2.8,fillOpacity:.18,interactive:false}).addTo(map);
          map.fitBounds(previous.getBounds(),{padding:[36,36],maxZoom:17,animate:false});
          if(switchBase){mini.tiles=background(map,fr,mini.error);mini.fr=fr;}
        }
        link(caption,'GLIMS · 2000','https://www.glims.org/');
        caption.append(' · '+t('Límit del sector sobre una ortofoto posterior. El perímetre groc correspon al 2000.','Límite del sector sobre una ortofoto posterior. El perímetro amarillo corresponde a 2000.','Sector shown over a later aerial image. The yellow outline dates from 2000.'));
      } else {
        caption.textContent=t('Sense perímetre identificat amb prou certesa. Consulta les fotos a la fitxa de l’OPCC.','Sin perímetro identificado con suficiente certeza. Consulta las fotos en la ficha del OPCC.','No confidently matched outline. View photographs in the OPCC record.');
      }
      print.replaceChildren();
      if(id===39||id===40)posets(print,false);
      links.replaceChildren();
      icon(link(links,t('Fotos de l’OPCC','Fotos del OPCC','OPCC photos'),opcc+slug+'/'),'M5 19L19 5 M6 5H19V18',17);
      button(links,t('Obre la fitxa','Abrir la ficha','Open record'),()=>{
        if(ctx.obreFitxa){
          ctx.obreFitxa(id);
          document.getElementById('card')?.scrollIntoView({block:'start'});
        } else location.hash='ag-'+id;
      });
      if(scroll&&window.matchMedia('(max-width:760px)').matches) panel.scrollIntoView({block:'nearest'});
    }
    function render(){
      const q=normalize(search.value);
      const subset=lost.filter(r=>(!q||normalize(r[1]).includes(q)||String(r[0])===q)&&(mountain.value===''||r[2]===Number(mountain.value))&&(!check.checked||mapped.has(r[0])));
      if(decade&&!subset.some(r=>inDecade(r,decade)))decade='';
      drawYears(subset);
      const rows=subset.filter(r=>!decade||inDecade(r,decade))
        .sort((a,b)=>year(b)-year(a)||a[0]-b[0]);
      counter.textContent=rows.length+' / '+lost.length+' · '+t('Aparells extingits','Aparatos extinguidos','Extinct ice bodies');
      list.replaceChildren();
      rows.forEach(row=>{
        const b=button(list,'',()=>open(row,true));
        b.value=row[0];
        el(b,'span','',row[1]);
        if(mapped.has(row[0])) {
          const label=el(b,'small','',t('Contorn','Contorno','Outline'));
          icon(label,'M3 5L9 3 15 5 21 3V19L15 21 9 19 3 21Z M9 3V19 M15 5V21',16);
        }
        el(b,'b','',when(row));
      });
      plot(rows);
      panel.hidden=!rows.length;
      if(rows.length){
        open(rows.find(r=>r[0]===focusId)||rows[0]);
        const target=list.querySelector('[aria-pressed=true]');
        if(target)list.scrollTop=Math.max(0,target.offsetTop-list.clientHeight/2+target.offsetHeight/2);
      }
      else el(list,'p','gm-detail',t('Cap coincidència. Revisa el nom i els filtres.','Sin resultados. Revisa el nombre y los filtros.','No matches. Check the name and filters.'));
    }
    search.maxLength=100;
    search.oninput=()=>{render();ctx.changed()};
    mountain.onchange=check.onchange=render;
    let shownTimeline=false;

    function resize(){
      for(const m of openedMaps)if(m.getContainer().clientWidth)m.invalidateSize({pan:false});
      if(mapBox.clientWidth)historyMap?.map.invalidateSize({pan:false});
    }
    if(typeof ResizeObserver!=='undefined'){
      watch=new ResizeObserver(resize);
      watch.observe(mapBox);
      watch.observe(loc);
    }
    const citations=el(root,'div','gx-links g-fonts');
    function resume(){
      if(root.hidden)return;
      navigation();
      resize();
      extra.get(viewed)?.update?.resume?.();
    }
    async function activate(which,params){
      const n=++nonce;
      if(which==='sector'&&!params&&viewed==='fotos'){
        const selected=extra.get('fotos').update?.state?.().foto;
        if(selected!=null&&selected!==index)ctx.select(selected);
      }
      extra.get(viewed)?.update?.pause?.();
      viewed=tabs.has(which)||extra.has(which)?which:'sector';
      if(viewed==='sud'&&params)guide.open=params.get('guia')==='1';
      navigation();
      cover.hidden=intro.hidden=trail.hidden=viewed!=='sector';
      section.hidden=viewed!=='temps';
      for(const [key,data] of extra)data.box.hidden=key!==viewed;
      citations.replaceChildren();
      ctx.link(citations,t('Fonts','Fuentes','Sources'),'#fonts');
      if(viewed==='sector')ctx.link(citations,t('Perímetres','Perímetros','Outlines'),'#fonts-limits');
      if(viewed==='temps')ctx.link(citations,'Criosfera · OPCC','https://criosfera.opcc-ctp.org/ca/');
      citations.hidden=extra.has(viewed);
      const tool=extra.get(viewed);
      if(tool){
        if(!tool.update){
          tool.box.textContent=t('Carregant…','Cargando…','Loading…');
          try{
            await ctx.load(viewed);
            if(n!==nonce)return;
            tool.box.replaceChildren();
            tool.update=window[tool.module]({...ctx,index,root:tool.box,select:ctx.jump,
              openSouth:()=>ctx.go('memoria',3,{h:'sud',...extra.get('sud').update?.state?.()}),
              openMaladeta:()=>ctx.go('memoria',3,{h:'maladeta',...extra.get('maladeta').update?.state?.()})
            })||(()=>{});
          }catch(err){
            if(n!==nonce)return;
            console.warn('Glaceres',viewed,err);
            tool.box.replaceChildren();
            button(tool.box,t('Torna-ho a provar','Volver a intentar','Try again'),()=>activate(viewed,params));
            return;
          }
        }
        if(params)tool.update.restore?.(params);
      }else if(viewed==='temps'){
        if(!params&&!shownTimeline)render();
        shownTimeline=true;
        if(params){
          search.value=(params.get('q')||'').slice(0,100);
          const v=+params.get('dec');
          decade=decades.includes(v)?v:'';
          mountain.value=[...mountain.options].some(o=>o.value===params.get('mt'))?params.get('mt'):'';
          check.checked=params.get('maps')==='1';
          if(byId.get(+params.get('ext'))?.[5]!=null)focusId=+params.get('ext');
          render();
          if(params.has('ext')&&visible.some(v=>v[0]===focusId))locate(focusId,true);
        }
      }else{
        if(root.dataset.sector!==String(index))update(index);
        if(params){
          const requested=params.get('aerial')==='1'?'flight':'archive';
          const mid=index===11&&params.get('mid')==='1';
          if(mode!==requested||middle!==mid){mode=requested;middle=mid;setPhoto()}
          if(params.has('wipe')&&/^([0-9]{1,2}|100)$/.test(params.get('wipe')))slide(+params.get('wipe'));
          const layers=[...toggles.querySelectorAll('[aria-pressed]')];
          const lines=params.get('lines');
          if(lines!==null&&/^[0-9]*$/.test(lines))layers.forEach((b,k)=>{
            // Els enllaços antics només tenien dos límits, 1850 i 2023.
            const id=which!=='ossoue'?k:k===layers.length-1?1:k===0?0:-1;
            if((b.getAttribute('aria-pressed')==='true')!==lines.includes(String(id)))b.click();
          });
          ctx.tools.restoreMap(historyMap?.map,peg,params);
        }
      }
      resume();
      ctx.changed();
    }
    update.resume=resume;
    update.pause=()=>{closeZoom();extra.get(viewed)?.update?.pause?.()};
    update.state=()=>{
      if(viewed==='temps')return {h:viewed,q:search.value,dec:decade,mt:mountain.value,maps:+check.checked,ext:focusId};
      if(viewed==='sector')return {h:viewed,wipe:wipe.value,aerial:+(mode==='flight'),mid:+middle,
        lines:[...toggles.querySelectorAll('[aria-pressed]')].map((b,i)=>b.getAttribute('aria-pressed')==='true'?i:'').join(''),...ctx.tools.mapState(historyMap?.map,peg)};
      return {h:viewed,...(viewed==='sud'&&guide.open?{guia:1}:{}),...extra.get(viewed)?.update?.state?.()};
    };
    update.restore=params=>activate(params.get('h')||'sector',params);
    if(!ctx.params)activate('sector');
    return update;
  };
})();
