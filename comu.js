// Safari (iPhone) no té requestIdleCallback: sense això, «(requestIdleCallback || setTimeout)(f, {timeout})» feia
// la feina diferida a l'instant, enmig de la primera pintada. Ara espera que el navegador pinti el fotograma.
if (!window.requestIdleCallback) {
  window.requestIdleCallback = function (f) {
    var t = 0;
    var id = requestAnimationFrame(function () { t = setTimeout(function () { f({ didTimeout: false, timeRemaining: function () { return 0; } }); }, 50); });
    return { r: id, get t() { return t; } };
  };
  window.cancelIdleCallback = function (h) { if (h) { cancelAnimationFrame(h.r); clearTimeout(h.t); } };
}
(function () {
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Neu que cau a la capçalera
  // Intensitat segons si ara neva al Pirineu (vegeu «Neva ara?» més avall): 0 = no neva, cap floc i cap bucle de
  // dibuix (si a la capçalera hi cau neu, és que ara neva de debò; i sense nevada la pàgina no repinta 60 cops per segon);
  // 1-3 = nevada feble, moderada, forta: més flocs, més grossos, més ràpids i amb una mica de vent.
  // Quan neva, el dibuix es fa en un fil a part (OffscreenCanvas dins d'un Worker) on el navegador ho permet: cada
  // fotograma de neu ja no obliga el fil principal a refer la pàgina sencera (a dalt de Clima, amb neu, el mòbil hi
  // dedicava ~3/4 del temps). El Worker només es crea el primer cop que neva; sense nevada no hi ha ni Worker ni missatges.
  var cv = document.getElementById('neu-cau');
  if (cv && !reduit) {
    // Al mòbil els flocs (punts borrosos) es veuen igual a 1x: 4-7 vegades menys píxels per fotograma
    var portada = document.getElementById('portada');
    // Mentre la pantalla d'entrada tapa la pàgina no cal dibuixar-la (estalvia feina al mòbil mentre carrega)
    var tapada = function () { return !!portada && !portada.hidden && !portada.classList.contains('fora'); };
    // Codi del dibuix, compartit pel Worker i pel camí de sempre (si el navegador no té OffscreenCanvas)
    var motorNeu = function (cv, raf) {
      var NEVADA = [{ n: 0, v: 1, r: 1, vent: 0 }, { n: 1.5, v: 1.25, r: 1.15, vent: 0.25 },
                    { n: 2.3, v: 1.5, r: 1.3, vent: 0.45 }, { n: 3.2, v: 1.85, r: 1.45, vent: 0.7 }];
      var cx = cv.getContext('2d'), flocs = [], w = 0, h = 0, dpr = 1, nivell = 0, actiu = true, tap = false, corre = false;
      function nouFloc(onsevol) {
        var N = NEVADA[nivell];
        return { x: Math.random() * w, y: onsevol ? Math.random() * h : -5,
                 r: (0.8 + Math.random() * 2.2) * N.r, v: (0.25 + Math.random() * 0.7) * N.v,
                 a: Math.random() * 6.28, o: 0.35 + Math.random() * 0.55 };
      }
      function mida() {
        cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
        var n = Math.round(w * h / 9000 * NEVADA[nivell].n);
        while (flocs.length < n) { flocs.push(nouFloc(true)); }
        flocs.length = n;
      }
      function pas() {
        // Fora de la pantalla, tapada per l'entrada o sense nevada, el bucle s'atura del tot; es torna a engegar quan cal
        if (!actiu || tap || !nivell) { corre = false; if (!nivell && w) { cx.clearRect(0, 0, w, h); } return; }
        cx.clearRect(0, 0, w, h);
        for (var i = 0; i < flocs.length; i++) {
          var f = flocs[i];
          f.y += f.v; f.a += 0.01; f.x += Math.sin(f.a) * 0.35 + NEVADA[nivell].vent;
          if (f.x > w + 5) { f.x = -5; }
          if (f.y > h + 5) { flocs[i] = nouFloc(false); continue; }
          cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.283);
          cx.fillStyle = 'rgba(255,255,255,' + f.o + ')'; cx.fill();
        }
        raf(pas);
      }
      return function (m) {
        var nou = 'nivell' in m && m.nivell !== nivell;
        if ('nivell' in m) { nivell = m.nivell; }
        if ('actiu' in m) { actiu = m.actiu; }
        if ('tap' in m) { tap = m.tap; }
        if ('w' in m) { w = m.w; h = m.h; dpr = m.dpr; }
        if (('w' in m || nou) && w) { mida(); }
        if (!nivell && w) { cx.clearRect(0, 0, w, h); }
        if (actiu && !tap && nivell && w && !corre) { corre = true; raf(pas); }
      };
    };
    var estat = { w: 0, h: 0, dpr: Math.min(window.devicePixelRatio || 1, window.matchMedia('(max-width: 700px)').matches ? 1 : 2),
      actiu: true, tap: tapada(), nivell: 0 }, envia = null;
    var arrenca = function () {
      if (cv.transferControlToOffscreen && window.Worker && window.Blob && window.URL && URL.createObjectURL) {
        try {
          var fora = cv.transferControlToOffscreen();
          var src = 'var motorNeu = ' + motorNeu.toString() + ';\nvar rebre = null;\n' +
            'var raf = self.requestAnimationFrame ? function (f) { self.requestAnimationFrame(f); } : function (f) { setTimeout(f, 16); };\n' +
            'self.onmessage = function (e) { if (e.data.cv) { rebre = motorNeu(e.data.cv, raf); } else if (rebre) { rebre(e.data); } };';
          var u = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
          var wk = new Worker(u); URL.revokeObjectURL(u);
          wk.postMessage({ cv: fora }, [fora]);
          envia = function (m) { wk.postMessage(m); };
        } catch (e) { envia = null; }
      }
      // Navegadors sense OffscreenCanvas en un Worker: el mateix dibuix al fil principal, com abans
      if (!envia) { try { envia = motorNeu(cv, function (f) { requestAnimationFrame(f); }); } catch (e) { envia = function () {}; } }
      envia(estat);
    };
    var posa = function (m) {
      for (var k in m) { estat[k] = m[k]; }
      if (envia) { envia(m); } else if (estat.nivell && estat.w) { arrenca(); }
    };
    window.nevaCapcalera = function (nv) { if (nv !== estat.nivell) { posa({ nivell: nv }); } };
    if (portada) {
      new MutationObserver(function () { var t = tapada(); if (t !== estat.tap) { posa({ tap: t }); } }).observe(portada, { attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { posa({ actiu: e[e.length - 1].isIntersecting }); }).observe(cv);
    }
    // La mida es llegeix quan el navegador ja ha fet el càlcul de la pàgina (ResizeObserver), no a mitja càrrega
    var llegeix = function () { posa({ w: cv.clientWidth, h: cv.clientHeight, dpr: estat.dpr }); };
    if (window.ResizeObserver) { new ResizeObserver(llegeix).observe(cv); } else { window.addEventListener('resize', llegeix); llegeix(); }
  }

  // 1b. Neva ara al Pirineu? Model d'Open-Meteo (temps actual, a 2.000 m) a les 7 zones del web.
  // Si neva, la capçalera neva més fort i surt un avís petit. Una consulta cada 20 min com a molt (localStorage).
  var cap = document.querySelector('header');
  if (cap && cv) {
    var ZN = [[42.70, 0.95, "l'Aran", 'Arán', 'Aran'], [42.55, 0.90, 'la Ribagorçana', 'Ribagorzana', 'Ribagorçana'],
      [42.60, 1.20, 'la Pallaresa', 'Pallaresa', 'Pallaresa'], [42.45, 1.72, 'Perafita-Puigpedrós', 'Perafita-Puigpedrós', 'Perafita-Puigpedrós'],
      [42.31, 1.72, 'el Cadí-Moixeró', 'Cadí-Moixeró', 'Cadí-Moixeró'], [42.38, 2.15, 'el Ter-Freser', 'Ter-Freser', 'Ter-Freser'],
      [42.22, 1.75, 'el Prepirineu', 'Prepirineo', 'Pre-Pyrenees']];
    // Dos punts més, només per a la boira: la plana de Lleida (180 m) i la Seu d'Urgell (690 m), on es fan les inversions
    var BOIRA_PT = [[41.62, 0.63, 180], [42.36, 1.46, 690]];
    var idi = (document.documentElement.lang || 'ca').slice(0, 2), ci = idi === 'es' ? 3 : idi === 'en' ? 4 : 2;
    var CLAU = 'neva-ara-v2', MAXT = 20 * 60000;
    var nivellCodi = function (c, sf) {   // codis WMO: 71/77/85 feble, 73 moderada, 75/86 forta
      if (c === 75 || c === 86) { return 3; }
      if (c === 73) { return 2; }
      if (c === 71 || c === 77 || c === 85 || sf > 0) { return 1; }
      return 0;
    };
    var frase = function (z, total) {
      var llista = function (a, i) { return a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' ' + i + ' ' + a[a.length - 1]; };
      if (idi === 'es') { return total ? 'Ahora nieva en todo el Pirineo' : 'Ahora nieva en ' + llista(z, 'y'); }
      if (idi === 'en') { return total ? 'Snowing now across the Pyrenees' : 'Snowing now in ' + llista(z, 'and'); }
      // Els noms porten l'article: «a el Cadí-Moixeró» → «al Cadí-Moixeró»
      return total ? 'Ara neva a tot el Pirineu' : 'Ara neva ' + llista(z.map(function (n) { return ('a ' + n).replace(/^a el /, 'al '); }), 'i');
    };
    var aplica = function (d) {
      if (d && d.cel && window.nuvolsCapcalera) { window.nuvolsCapcalera(d.cel); }
      if (!d || !d.nivell) { return; }
      if (!reduit && window.nevaCapcalera) { window.nevaCapcalera(d.nivell); }
      var noms = d.zones.map(function (k) { return ZN[k][ci]; });
      var av = document.createElement('span');
      av.className = 'neva-ara';
      var tot = d.zones.length === ZN.length, n = d.zones.length;
      var curt = tot || n < 2 ? frase(noms, tot) : idi === 'es' ? 'Ahora nieva en ' + n + ' zonas del Pirineo' :
        idi === 'en' ? 'Snowing now in ' + n + ' Pyrenees zones' : 'Ara neva a ' + n + ' zones del Pirineu';
      var s1 = document.createElement('span'), s2 = document.createElement('span');
      s1.className = 'llarg'; s1.textContent = '❄ ' + frase(noms, tot);
      s2.className = 'curt'; s2.textContent = '❄ ' + curt;
      av.appendChild(s1); av.appendChild(s2);
      cap.classList.add('nevant');   // cel tapat: el sol o la lluna gairebé no es veuen
      av.title = idi === 'en' ? 'Open-Meteo weather model, current conditions at 2,000\u00a0m' :
        idi === 'es' ? 'Modelo meteorológico Open-Meteo, condiciones actuales a 2.000\u00a0m' : 'Model meteorològic Open-Meteo, condicions actuals a 2.000\u00a0m';
      cap.appendChild(av);
    };
    var desat = null;
    try { desat = JSON.parse(localStorage.getItem(CLAU)); } catch (e) { desat = null; }
    // Núvols de la capçalera amb el temps d'ara: vent mitjà de les 7 zones (només la part est-oest, que és la que es veu)
    // i nuvolositat mitjana. Velocitat 0,6-1,8 vegades la de sempre; amb cel ras (< 15 %) en queden tres i més fluixos.
    var celDe = function (dir, v, cob) {
      var u = 0, n = 0, c = 0, nc = 0;
      for (var k = 0; k < dir.length; k++) {
        if (dir[k] != null && v[k] != null) { u += -Math.sin(dir[k] * Math.PI / 180) * v[k]; n++; }
        if (cob[k] != null) { c += cob[k]; nc++; }
      }
      if (!n && !nc) { return null; }
      u = n ? u / n : 0; c = nc ? c / nc : 50;
      return { vel: Math.max(0.6, Math.min(1.8, (Math.abs(u) + 10) / 25)), est: u < -2, dens: c < 15 ? 0.75 : 0.8 + 0.35 * c / 100, ras: c < 15 };
    };
    // Boira (0-1): boira (codis WMO 45/48) a la plana, a la vall o a les zones, o bé núvol baix a la plana (>= 80 %)
    // amb el Pirineu més aviat clar (<= 50 %): mar de núvols. Sense dades, sense boira.
    var boiraDe = function (pl, zones, cobZ) {
      var fog = function (c) { return c === 45 || c === 48; }, b = 0;
      if (pl.some(function (z) { return fog((z.current || {}).weather_code); }) || zones.some(function (z) { return fog((z.current || {}).weather_code); })) { b = 1; }
      var cz = cobZ.filter(function (v) { return v != null; }), mz = cz.length ? cz.reduce(function (a, v) { return a + v; }, 0) / cz.length : 100;
      var baix = pl[0] && pl[0].current ? pl[0].current.cloud_cover_low : null;
      if (!b && baix != null && baix >= 80 && mz <= 50) { b = 0.8; }
      return b;
    };
    var prova = /[?&]neva=(\d)/.exec(location.search);   // per provar: ?neva=0..3
    var provaCel = /[?&]vent=(\d+),(\d+),(\d+)/.exec(location.search);   // per provar: ?vent=direcció,km/h,% núvols (p. ex. 90,40,80)
    var provaBoira = /[?&]boira=([01])/.exec(location.search);   // per provar: ?boira=1 / ?boira=0
    if (provaBoira) {
      aplica({ nivell: 0, zones: [], cel: { boira: +provaBoira[1] } });
    } else if (provaCel) {
      aplica({ nivell: 0, zones: [], cel: celDe([+provaCel[1]], [+provaCel[2]], [+provaCel[3]]) });
    } else if (prova) {
      aplica({ nivell: +prova[1], zones: +prova[1] ? [0, 2, 3] : [] });
    } else if (desat && Date.now() - desat.t < MAXT) {
      aplica(desat);
    } else {
      var consulta = function () {
        var u = 'https://api.open-meteo.com/v1/forecast?latitude=' + ZN.map(function (z) { return z[0]; }).concat(BOIRA_PT.map(function (z) { return z[0]; })).join(',') +
          '&longitude=' + ZN.map(function (z) { return z[1]; }).concat(BOIRA_PT.map(function (z) { return z[1]; })).join(',') +
          '&elevation=' + ZN.map(function () { return 2000; }).concat(BOIRA_PT.map(function (z) { return z[2]; })).join(',') +
          '&current=snowfall,weather_code,cloud_cover,cloud_cover_low,wind_speed_10m,wind_direction_10m';
        fetch(u).then(function (r) { return r.ok ? r.json() : null; }).then(function (r) {
          if (!r) { return; }
          var tots = Array.isArray(r) ? r : [r], a = tots.slice(0, ZN.length), pl = tots.slice(ZN.length), d = { t: Date.now(), nivell: 0, zones: [] }, dir = [], vv = [], cob = [];
          a.forEach(function (z, k) {
            var c = z.current || {}, nv = nivellCodi(c.weather_code, c.snowfall || 0);
            if (nv) { d.zones.push(k); d.nivell = Math.max(d.nivell, nv); }
            dir.push(c.wind_direction_10m); vv.push(c.wind_speed_10m); cob.push(c.cloud_cover);
          });
          d.cel = celDe(dir, vv, cob) || {};
          d.cel.boira = boiraDe(pl, a, cob);
          try { localStorage.setItem(CLAU, JSON.stringify(d)); } catch (e) { /* sense espai: no passa res */ }
          aplica(d);
        }).catch(function () { /* sense xarxa: sense flocs (no sabem si neva) */ });
      };
      // Després de carregar la pàgina, quan el navegador estigui lliure: no resta velocitat
      var tard = function () { (window.requestIdleCallback || setTimeout)(consulta, { timeout: 4000 }); };
      if (document.readyState === 'complete') { tard(); } else { window.addEventListener('load', tard); }
    }
  }

  // 1c. La neu dels cims de la capçalera baixa fins a la cota de neu d'avui (cel.js la dibuixa; aquí es llegeix i es desa)
  // Una sola veritat: la cota del 50 % de tota l'àrea de l'última imatge Sentinel-2, amb la mateixa regla que la portada
  // (almenys un 2 % nevat i R² ≥ 0,7). Sense cota perquè gairebé no hi ha neu: només els cims més alts.
  if (cap && window.neuCapcalera && window.fetch) {
    var llegeixCota = function () {
      fetch('dades/actual.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (a) {
        var z = a && a.zones && a.zones["Tota l'àrea"]; if (!z) { return; }
        var c = z.cota != null && z.pct_nevat != null && z.pct_nevat >= 2 && (z.r2 == null || z.r2 >= 0.7) ? z.cota
          : z.pct_nevat != null && z.pct_nevat < 2 ? 3300 : z.cota == null ? 3100 : null, sense = c !== z.cota;   // 3300 i 3100 només són per dibuixar
        if (c == null) { return; }
        try { localStorage.setItem('cap-cota-v1', JSON.stringify({ cota: c, data: a.data, sense: sense, est: !window.regio && window.notaEst && (window.notaEst(a) || {}).data || undefined })); } catch (e) { /* res */ }
        window.neuCapcalera(c);
      }).catch(function () { /* sense xarxa: la neu que ja hi havia */ });
    };
    var provaCota = /[?&]cota=(\d{3,4})/.exec(location.search);   // per provar: ?cota=1600
    if (provaCota) { window.neuCapcalera(+provaCota[1]); }
    else if (document.readyState === 'complete') { (window.requestIdleCallback || setTimeout)(llegeixCota, { timeout: 3000 }); }
    else { window.addEventListener('load', function () { (window.requestIdleCallback || setTimeout)(llegeixCota, { timeout: 3000 }); }); }
  }

  // 1d. Noms dels cims de la capçalera: en passar-hi per sobre (o tocar-los al mòbil) surt la neu d'avui al cim
  // (la mateixa xifra i el mateix veredicte de la seva fitxa, dades/llocs.json) i l'enllaç a la fitxa
  var etCims = cap ? cap.querySelectorAll('.cims-sk span[data-lloc]') : [];
  if (etCims.length && window.fetch) {
    var lgC = (document.documentElement.lang || 'ca').slice(0, 2);
    var TC = {
      ca: { fr: ['Ben nevat', 'Neu a clapes', 'Poca neu', 'Sense neu'], quasi: 'Gairebé sense neu', img: 'Sentinel-2, ', fitxa: 'Fitxa del cim →', neu: 'de neu', mes: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'], mil: '.' },
      es: { fr: ['Bien nevado', 'Nieve a manchas', 'Poca nieve', 'Sin nieve'], quasi: 'Casi sin nieve', img: 'Sentinel-2, ', fitxa: 'Ficha de la cumbre →', neu: 'de nieve', mes: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'], mil: '.' },
      en: { fr: ['Mostly snow-covered', 'Patchy snow', 'Little snow', 'No snow'], quasi: 'Almost no snow', img: 'Sentinel-2, ', fitxa: 'Peak page →', neu: 'snow', mes: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], mil: ',' }
    }[lgC] || null;
    var dadesLlocs = null, tip = null, tipDe = null, tancaT = null, toc = false;
    var llocs = function () {
      if (!dadesLlocs) { dadesLlocs = fetch('dades/llocs.json').then(function (r) { return r.ok ? r.json() : null; }).then(window.llocsVista).catch(function () { return null; }); }
      return dadesLlocs;
    };
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var url = function (id) { return (lgC === 'ca' ? '' : lgC + '/') + 'cims/' + id + '.html'; };
    var tanca = function () {
      clearTimeout(tancaT);
      if (tipDe) { tipDe.classList.remove('obert'); }
      if (tip) { tip.classList.remove('vist'); var t0 = tip; setTimeout(function () { if (!t0.classList.contains('vist')) { t0.hidden = true; } }, 200); }
      tipDe = null;
    };
    var obre = function (et) {
      clearTimeout(tancaT);
      if (tipDe === et) { return; }
      tanca();
      tipDe = et; et.classList.add('obert');
      var id = et.getAttribute('data-lloc');
      llocs().then(function (d) {
        if (tipDe !== et || !TC) { return; }
        var L = d && d.cims && d.cims[id];
        if (!tip) {
          tip = document.createElement('div'); tip.className = 'cim-tip'; tip.setAttribute('role', 'tooltip');
          tip.addEventListener('mouseenter', function () { clearTimeout(tancaT); });
          tip.addEventListener('mouseleave', function () { tancaT = setTimeout(tanca, 250); });
          cap.appendChild(tip);
        }
        var alt = L ? String(L.alt).replace(/(\d)(\d{3})$/, '$1' + TC.mil + '$2') + ' m' : '';
        var p = L && L.pct != null ? L.pct : null, k = p == null ? -1 : p >= 70 ? 0 : p >= 40 ? 1 : p >= 15 ? 2 : 3;
        var dt = d && d.data ? new Date((L && L.data || d.data) + 'T12:00:00') : null;   // L.data: imatge pròpia de les zones de l'est
        var quan = dt ? dt.getDate() + ' ' + TC.mes[dt.getMonth()] : '';
        tip.innerHTML = '<b>' + esc(L ? L.nom : et.textContent) + (alt ? ' <span style="font-weight:400;opacity:.75">' + alt + '</span>' : '') + '</b>' +
          (p != null ? '<span class="ct-pct"><strong>' + p + ' %</strong> ' + TC.neu + '</span><span class="ct-barra"><i style="width:' + Math.max(2, Math.min(100, p)) + '%"></i></span>' +
            '<span>' + (k === 3 && p > 0 ? TC.quasi : TC.fr[k]) + '</span>' : '') +
          (quan ? '<small>' + TC.img + quan + '</small>' : '') +
          '<a href="' + url(id) + '">' + TC.fitxa + '</a>';
        tip.hidden = false;
        // A sobre del nom, sense sortir de la capçalera
        var rc = cap.getBoundingClientRect(), re = et.getBoundingClientRect(), w = tip.offsetWidth;
        var x = Math.max(8, Math.min(rc.width - w - 8, re.left + re.width / 2 - rc.left - w / 2));
        tip.style.left = x + 'px'; tip.style.top = (re.top - rc.top) + 'px';
        requestAnimationFrame(function () { if (tipDe === et) { tip.classList.add('vist'); } });
      });
    };
    [].forEach.call(etCims, function (et) {
      et.addEventListener('pointerdown', function (e) { toc = e.pointerType !== 'mouse'; });
      et.addEventListener('mouseenter', function () { if (!toc) { llocs(); obre(et); } });
      et.addEventListener('mouseleave', function () { if (!toc) { tancaT = setTimeout(tanca, 250); } });
      et.addEventListener('click', function (e) {
        e.stopPropagation();
        // Ratolí: el nom porta a la fitxa. Tàctil: el primer toc obre l'etiqueta (que té l'enllaç), el segon la tanca
        if (!toc) { location.href = url(et.getAttribute('data-lloc')); return; }
        if (tipDe === et) { tanca(); } else { obre(et); }
      });
    });
    document.addEventListener('click', function (e) { if (tip && tipDe && !tip.contains(e.target)) { tanca(); } });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { tanca(); } });
    window.addEventListener('resize', tanca);
  }

  // 2. Aparició en fer scroll + comptadors de les xifres
  function compta(el) {
    var fi = Number(el.getAttribute('data-compta')), ini = fi > 1000 ? fi - 30 : 0, t0 = null;
    if (reduit) { el.textContent = fi; return; }
    function f(t) {
      if (!t0) { t0 = t; }
      var k = Math.min((t - t0) / 1200, 1), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(ini + (fi - ini) * e);
      if (k < 1) { requestAnimationFrame(f); }
    }
    requestAnimationFrame(f);
  }
  var revela = document.querySelectorAll('.revela');
  // En arribar d'una altra pàgina amb el fos (transició entre pàgines), el que ja es veu a la pantalla hi és des del
  // primer moment: si no, al fos de la pàgina s'hi sumava el de cada bloc i tot semblava rentat una estona
  window.revelaJa = window.revelaJa || function () {
    var h = window.innerHeight;
    document.querySelectorAll('.revela:not(.visible)').forEach(function (el) {
      var r = el.getBoundingClientRect(); if (r.top >= h || r.bottom <= 0) { return; }
      el.style.transition = 'none'; el.classList.add('visible');
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.style.transition = ''; }); });
    });
  };
  window.addEventListener('pagereveal', function (e) { if (e.viewTransition) { window.revelaJa(); } });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entrades) {
      entrades.forEach(function (e) {
        if (!e.isIntersecting) { return; }
        e.target.classList.add('visible');
        e.target.querySelectorAll('[data-compta]').forEach(compta);
        io.unobserve(e.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });   // amb 0 també funciona amb seccions molt altes (mòbil)
    revela.forEach(function (el) { io.observe(el); });
  } else {
    revela.forEach(function (el) { el.classList.add('visible'); });
  }

  // 3. Botó de mode clar / fosc, al costat del selector d'idioma (per defecte segueix el sistema; la tria es recorda)
  var lloc = document.querySelector('header .idiomes') || document.querySelector('header nav .seccions') || document.querySelector('header nav');
  if (lloc) {
    var arrel = document.documentElement;
    var TXT = { ca: ['Mode fosc', 'Mode clar'], es: ['Modo oscuro', 'Modo claro'], en: ['Dark mode', 'Light mode'] };
    var txt = TXT[(arrel.lang || 'ca').slice(0, 2)] || TXT.ca;
    var esFosc = function () { var t = arrel.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; };
    var boto = document.createElement('button');
    boto.type = 'button'; boto.className = 'boto-tema';
    var etiqueta = function () {
      var f = esFosc(), t = f ? txt[1] : txt[0];
      // Icona de línia (lluna / sol), nítida a qualsevol pantalla; abans eren els glifs ☾ ☀ de la font del sistema
      boto.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
        (f ? '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'
           : '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>') + '</svg>';
      boto.title = t; boto.setAttribute('aria-label', t);
    };
    etiqueta();
    boto.addEventListener('click', function () {
      var nou = esFosc() ? 'clar' : 'fosc';
      arrel.setAttribute('data-tema', nou);
      try { localStorage.setItem('tema', nou); } catch (e) {}
      etiqueta();
      // Els gràfics i mapes es tornen a pintar després que el canvi de colors ja sigui a la pantalla (als mòbils lents,
      // fer-ho dins del toc el retardava més d'un segon)
      requestAnimationFrame(function () { setTimeout(function () { document.dispatchEvent(new Event('canvitema')); }, 0); });
    });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', etiqueta);
    lloc.appendChild(boto);
  }
})();

// El Geoíndex d'allaus de l'ICGC, en la llengua de la pàgina (les mateixes adreces que GEOINDEX a scripts/llocs_pagines.py)
window.URL_GEOINDEX = 'https://www.icgc.cat/' + ({
  es: 'es/Herramientas-y-visores/Visores/Visualizadores-Geoindex/Geoindex-Aludes',
  en: 'en/Tools-and-viewers/Viewers/Geoindex-viewers/Geoindex-Avalanches'
}[(document.documentElement.lang || 'ca').slice(0, 2)] || 'ca/Eines-i-visors/Visors/Visualitzadors-Geoindex/Geoindex-Allaus');

// 4b. Confiança de les xifres d'avui (la mateixa regla a tot el web; el widget.html en té una còpia).
//    Mira dues coses de la imatge Sentinel-2 d'on surt la xifra:
//      - quants dies fa (compten en hora de Catalunya),
//      - quina part de la zona es veia (sense núvols).
//    Alta: 5 dies o menys i almenys el 70 % de la zona visible. Mitjana: de 6 a 10 dies, o entre el 50 i el 70 % visible.
//    Baixa: més de 10 dies o menys de la meitat visible. Per què aquests llindars: qualitat/proves/confianca.py (amb dies clars, el % nevat
//    canvia una mediana de 5 punts en 5 dies i de 9 punts en 6-10 dies; amb menys de la meitat visible, l'error
//    de l'estimació sota núvols es triplica; amb un 50-70 % visible, la diferència amb MODIS ja és la meitat més gran). Explicat a com-funciona.html#confianca.
window.CONFIANCA = { diesAlta: 5, diesMitjana: 10, minVisible: 50, minAlta: 70 };
// «l'11 de gener» i «l'1 de febrer»: davant de l'1 i de l'11, l'article s'apostrofa. Només en català: es/ i en/ tradueixen el text amb «el»
window.elDia = function (article, data) {
  var ap = { el: 'l\'', del: 'de l\'', al: 'a l\'', El: 'L\'' }[article];
  return ap && document.documentElement.lang === 'ca' && /^11?(?!\d)/.test(data) ? ap + data : article + ' ' + data;
};
// El mateix per a una frase ja feta («Imatge del {0}»): «del 1 de gener» → «de l'1 de gener», «al 11 %» → «a l'11 %». «el 1.200» i «el 1r» no canvien.
window.elsDies = function (t) {
  return document.documentElement.lang !== 'ca' ? t : String(t).replace(/(^|[^\wÀ-ÿ])([Dd]e|[Aa]|[Ee])l ((?:<b>)?)(11?)(?![.,]?\d|[\wÀ-ÿ])/g, function (m, p, a, b, n) {
    return p + (a === 'E' ? 'L\'' : a === 'e' ? 'l\'' : a + ' l\'') + b + n; });
};
window.diesDes = function (dataISO) {
  var avui = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return Math.max(0, Math.round((Date.parse(avui + 'T00:00:00Z') - Date.parse(dataISO + 'T00:00:00Z')) / 86400000));
};
// 4a. «Avui» només quan la imatge és d'avui. Si l'última imatge clara de Sentinel-2 és d'un altre dia, els títols i les
//    etiquetes de les xifres del satèl·lit diuen «Última imatge clara · 7 des.» (una sola regla a tot el web).
//    Els textos van en català: i18n/idioma.js els tradueix (i el mes de la data) a les pàgines es/ i en/.
window.MESOS_CURTS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
// Càlcul de reserva (qualitat/recalcul/publica.py): si Earth Engine falla, la imatge de dades/actual.json es pot haver calculat
// amb un altre programa (origen: 'reserva'). Es diu amb una etiqueta curta al costat de la data, sense cap avís, i no es compara amb altres temporades.
// Qui llegeix actual.json crida marcaReserva(a) abans de pintar res.
window.marcaReserva = function (a) { window.imatgeReserva = a && a.origen === 'reserva' ? a.data : null; return !!window.imatgeReserva; };
window.quanImatge = function (dataISO) {
  var p = String(dataISO).split('-'), dies = window.diesDes(dataISO);
  var curta = Number(p[2]) + ' ' + window.MESOS_CURTS[Number(p[1]) - 1];
  var reserva = !!window.imatgeReserva && window.imatgeReserva === dataISO;
  return { dies: dies, avui: dies === 0, curta: curta, reserva: reserva,
    etiqueta: reserva ? 'Càlcul de reserva · ' + curta : dies === 0 ? 'Imatge d\'avui' : 'Última imatge clara · ' + curta,
    fa: dies === 0 ? 'Imatge d\'avui' : dies === 1 ? 'Imatge d\'ahir' : 'Imatge de fa ' + dies + ' dies' };
};
// 4a-bis. Edat de la dada: tres estats visibles, amb una sola regla a tot el web (widget.html, panell.html i la pantalla d'entrada
//    de la portada en tenen una còpia, perquè no carreguen aquest fitxer o surten abans).
//      'recent': 10 dies o menys (CONFIANCA.diesMitjana); 'vella': més de 10 dies; 'fora': més de 10 dies i som fora de la
//      temporada de seguiment (de l'1 de novembre a l'1 de juny), quan no s'espera cap imatge nova.
window.estatDada = function (dataISO) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dataISO))) { return null; }
  var dies = window.diesDes(dataISO);
  if (dies <= window.CONFIANCA.diesMitjana) { return { estat: 'recent', dies: dies }; }
  var md = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).slice(5);
  return { estat: md > '06-01' && md < '11-01' ? 'fora' : 'vella', dies: dies };
};
// Avís que surt sol a cada [data-avis-dada] (i a dalt de les fitxes de cims, estacions i rutes) quan la dada no és recent.
// Frases senceres en els tres idiomes: per això l'element porta translate="no".
var AVIS_DADA = {
  ca: { mesos: ['de gener', 'de febrer', 'de març', 'd\'abril', 'de maig', 'de juny', 'de juliol', 'd\'agost', 'de setembre', 'd\'octubre', 'de novembre', 'de desembre'],
    data: function (d, m, a) { return d + ' ' + m + ' de ' + a; }, del: function (d, t) { return (d === 1 || d === 11 ? 'de l\'' : 'del ') + t; },
    tot: ['clara que tenim', 'clara que tenim de tot el Pirineu català'], zona: 'clara que tenim d\'aquesta zona', est: 'Les zones de l\'est ja en tenen una {del}.',
    curts: ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'],
    nota: ['a l\'est, {c}', 'A les zones de l\'est n\'hi ha una de més nova, {del}.', 'Més nou: {z}.'],
    vella: ['Dada {del}, de fa {n} dies.', 'És l\'última imatge clara que tenim. Des d\'aleshores la neu pot haver canviat molt.'],
    fora: ['Fora de temporada.', 'El seguiment diari va de l\'1 de novembre a l\'1 de juny. Les xifres del satèl·lit són {del}, no d\'avui.'] },
  es: { mesos: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    data: function (d, m, a) { return d + ' de ' + m + ' de ' + a; }, del: function (d, t) { return 'del ' + t; },
    tot: ['despejada que tenemos', 'despejada que tenemos de todo el Pirineo catalán'], zona: 'despejada que tenemos de esta zona', est: 'Las zonas del este ya tienen una {del}.',
    curts: ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sept.', 'oct.', 'nov.', 'dic.'],
    nota: ['en el este, {c}', 'En las zonas del este hay una más reciente, {del}.', 'Más reciente: {z}.'],
    vella: ['Dato {del}, de hace {n} días.', 'Es la última imagen despejada que tenemos. Desde entonces la nieve puede haber cambiado mucho.'],
    fora: ['Fuera de temporada.', 'El seguimiento diario va del 1 de noviembre al 1 de junio. Las cifras del satélite son {del}, no de hoy.'] },
  en: { mesos: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    data: function (d, m, a) { return d + ' ' + m + ' ' + a; }, del: function (d, t) { return 'from ' + t; },
    tot: ['clear image we have', 'clear image we have of the whole Catalan Pyrenees'], zona: 'clear image we have of this zone', est: 'The eastern zones already have one {del}.',
    curts: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'],
    nota: ['east, {c}', 'The eastern zones have a newer one, {del}.', 'Newer: {z}.'],
    vella: ['Data {del}, {n} days ago.', 'This is the latest clear image we have. The snow may have changed a lot since then.'],
    fora: ['Out of season.', 'Daily monitoring runs from 1 November to 1 June. The satellite figures are {del}, not from today.'] }
};
// La frase «hi ha zones amb una imatge més nova», igual a tot el web i en la llengua de la pàgina (l'element porta translate="no").
//   Torna null si cap zona no en té. curta: «a l'est, 24 des.» · frase: «A les zones de l'est n'hi ha una de més nova, del 24 de desembre.»
//   A les altres regions (window.regio) cada zona pot ser d'un dia: «Més nou: Jacetània, 25 des.; Alt Gàllego, 23 des.» a totes dues.
//   scripts/nota_est.py diu el mateix al que s'escriu amb Python
window.notaEst = function (a) {
  a = a && a.base || a;
  var e = a && a.est;
  if (!e || !e.zones || !Object.keys(e.zones).length || !(e.data > a.data)) { return null; }
  var L = AVIS_DADA[(document.documentElement.lang || 'ca').slice(0, 2)] || AVIS_DADA.ca;
  var curta = function (iso) { var p = iso.split('-'); return Number(p[2]) + '\u00a0' + L.curts[Number(p[1]) - 1]; };
  if (window.regio) {
    var z = Object.keys(e.zones).map(function (n) { return [n, e.zones[n].data || e.data]; }).sort(function (x, y) { return x[1] < y[1] ? 1 : x[1] > y[1] ? -1 : 0; });
    var t = L.nota[2].replace('{z}', z.map(function (x) { return x[0] + ', ' + curta(x[1]); }).join('; ')).replace(/\.+$/, '');
    return { data: e.data, curta: t, frase: t + '.' };
  }
  return { data: e.data, curta: L.nota[0].replace('{c}', curta(e.data)), frase: L.nota[1].replace('{del}', delDia(L, e.data)) };
};
function delDia(L, iso) { var p = iso.split('-'), d = Number(p[2]), m = L.mesos[Number(p[1]) - 1]; return L.del(d, L === AVIS_DADA.es ? d + ' de ' + m : d + ' ' + m); }
// tot: true si la data és la de l'última imatge sencera; si hi ha zones amb una de més nova (actual.est), la data d'aquesta, i l'avís
// també ho diu. 'zona': la data és la d'una zona o un lloc (n'hi pot haver de més noves en un altre lloc)
window.avisDada = function (el, dataISO, tot) {
  var e = window.estatDada(dataISO);
  if (!el || !e) { return; }
  if (el.style.visibility) { el.style.visibility = el.style.height = ''; }   // l'espai que la portada li guardava (index.html)
  el.hidden = e.estat === 'recent';
  if (el.hidden) { el.textContent = ''; return; }
  var L = AVIS_DADA[(document.documentElement.lang || 'ca').slice(0, 2)] || AVIS_DADA.ca, p = dataISO.split('-');
  var del = L.del(Number(p[2]), L.data(Number(p[2]), L.mesos[Number(p[1]) - 1], p[0]));
  var omple = function (t) { return t.replace('{del}', del).replace('{n}', e.dies); };
  el.setAttribute('translate', 'no'); el.setAttribute('role', 'status'); el.setAttribute('data-estat', e.estat);
  el.textContent = '';
  var b = document.createElement('b'); b.textContent = omple(L[e.estat][0]);
  el.appendChild(b); var t = omple(L[e.estat][1]);
  if (tot && e.estat === 'vella') {
    t = t.replace(L.tot[0], tot === 'zona' ? L.zona : L.tot[1]);
    if (typeof tot === 'string' && tot > dataISO && tot !== 'zona') { t += ' ' + L.est.replace('{del}', delDia(L, tot)); }
  }
  el.appendChild(document.createTextNode(' ' + t));
};
// Percentatges molt petits: si hi ha neu, mai «0 %». q és la quantitat (km² o ha) i pas, el graó de l'arrodoniment (1 o 0,1).
window.pctPetit = function (pct, q, pas) {
  pas = pas || 1;
  if (pct == null || !(q > 0) || pct >= pas / 2) { return null; }
  return '<\u00a0' + pas.toLocaleString('ca-ES');
};
// Textos de la posició en la llengua de la pàgina: l'element que els mostra porta translate="no".
//   curt: «8a de 8» · que: «temporades, de més a menys neu» · sencer: tot junt
//   frase(km, data): «532 km² de neu: la menys nevada de 8 temporades per aquesta data» (amb data, si la imatge no és d'avui)
window.posicioText = function (p) {
  if (!p) { return null; }
  var l = (document.documentElement.lang || 'ca').slice(0, 2), en = l === 'en', es = l === 'es', n = p.lloc, u = n % 10;
  var ord = n + (en ? (n % 100 >= 10 && n % 100 <= 20 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th') : es ? '.ª' : 'a');
  var curt = (ord + (en ? ' of ' : ' de ') + p.de).replace(/ /g, '\u00a0');
  var que = en ? 'seasons, most to least snow' : es ? 'temporadas, de más a menos nieve' : 'temporades, de més a menys neu';
  var ordre = en ? 'most to least snow' : es ? 'de más a menos nieve' : 'de més a menys neu';   // on l'etiqueta ja diu «Entre temporades»
  return { curt: curt, que: que, ordre: ordre, sencer: curt + ' ' + que,
    frase: function (km, dataISO) {
      var primera = n === 1, darrera = n === p.de, q = dataISO && window.diesDes(dataISO) > 0 ? String(dataISO).split('-') : null, dia = q && Number(q[2]);
      var mes = q && AVIS_DADA[en ? 'en' : es ? 'es' : 'ca'].mesos[Number(q[1]) - 1];
      if (en) { return km + '\u00a0km² of snow' + (q ? ' on ' + dia + ' ' + mes : '') + ': the ' + (darrera ? 'least snowy' : primera ? 'snowiest' : ord + ' snowiest') + ' of ' + p.de + ' seasons for the date'; }
      if (es) { return km + '\u00a0km² de nieve' + (q ? ' el ' + dia + ' de ' + mes : '') + ': la ' + (darrera ? 'menos nevada' : primera ? 'más nevada' : ord + ' más nevada') + ' de ' + p.de + ' temporadas' + (q ? ' para aquella fecha' : ' para esta fecha'); }
      return km + '\u00a0km² de neu' + (q ? (dia === 1 || dia === 11 ? ' l\'' : ' el ') + dia + ' ' + mes : '') + ': la ' + (darrera ? 'menys nevada' : primera ? 'més nevada' : ord + ' més nevada') + ' de ' + p.de + ' temporades' + (q ? ' per aquella data' : ' per aquesta data');
    } };
};
// Elements estàtics que diuen «avui» d'una xifra del satèl·lit: <h2 data-img="pastilla" data-img-sense="On hi ha neu">On hi ha neu avui</h2>
//   data-img-sense: el text sense «avui» (si la imatge no és d'avui substitueix el primer tros de text)
//   data-img="pastilla": hi afegeix la pastilla «Última imatge clara · 7 des.»; data-img="data": hi afegeix « · 7 des.»;
//   data-img="cap": només canvia el text (per a enllaços i botons curts)
window.marcaImatge = function (dataISO, arrel) {
  if (!dataISO) { return; }
  var q = window.quanImatge(dataISO);
  [].forEach.call((arrel || document).querySelectorAll('[data-img]'), function (el) {
    if (el.getAttribute('data-img-fet') === dataISO) { return; }
    el.setAttribute('data-img-fet', dataISO);
    var vell = el.querySelector('.quan-img'); if (vell) { var abans = vell.previousSibling; if (abans && abans.nodeType === 3 && abans.nodeValue === ' ') { abans.remove(); } vell.remove(); }
    if (q.avui && !q.reserva) { if (el.hasAttribute('data-img-avui')) { el.firstChild.nodeValue = el.getAttribute('data-img-avui'); } return; }
    var t = el.firstChild, sense = el.getAttribute('data-img-sense');
    if (sense != null && t && t.nodeType === 3) {
      if (!el.hasAttribute('data-img-avui')) { el.setAttribute('data-img-avui', t.nodeValue); }
      t.nodeValue = sense;
    }
    if (el.getAttribute('data-img') === 'cap') { return; }
    var s = document.createElement('span');
    if (el.getAttribute('data-img') === 'data') { s.className = 'quan-img quan-img-d'; s.textContent = '\u00a0· ' + (q.reserva ? q.etiqueta : q.curta); }
    else { s.className = 'quan-img'; s.textContent = q.etiqueta; s.title = q.fa; }
    s.setAttribute('data-dies', q.dies);
    // la pastilla va just després del text (abans d'enllaços o etiquetes BETA que hi pugui haver)
    // L'espai separa la pastilla del títol, i si salta de línia no la deixa entrada (com passava amb un marge)
    if (t && t.nodeType === 3) { el.insertBefore(s, t.nextSibling); } else { el.appendChild(s); }
    if (s.className === 'quan-img' && s.previousSibling) { el.insertBefore(document.createTextNode(' '), s); }
  });
};
(function () {
  // La data de l'última visita es desa: en obrir la pàgina, l'avís ja surt al primer dibuix, al seu lloc, i el contingut no fa
  // un salt cap avall quan arriba dades/actual.json (que hi torna a passar i, si la data ha canviat, el corregeix)
  var clau = null, desat = null;
  try { clau = 'avis-dada:' + new URL('dades/actual.json', document.baseURI).pathname; desat = JSON.parse(localStorage.getItem(clau) || 'null'); } catch (e) {}
  var posa = function (a) {
    var v = window.dataVista || a.data;
    [].forEach.call(document.querySelectorAll('[data-avis-dada]'), function (el) {
      // «nova» (portada): la data que compta és la de la imatge més nova, perquè la frase de dalt ja diu de quin dia és la resta
      if (el.getAttribute('data-avis-dada') === 'nova') { window.avisDada(el, window.dataAvis || (a.est || a).data); return; }
      window.avisDada(el, v, window.zonaAvis ? 'zona' : a.est && v === a.data ? a.est.data : v !== a.data && 'zona');
    });
    return v;
  };
  // Fitxes de cims, estacions i rutes: la data de la dada ja és a la pàgina (window.LLOC)
  var fitxa = function () {
    var cap = document.querySelector('.ll-pag > .ll-cap');
    if (!cap || !window.LLOC || !window.LLOC.data || (cap.nextElementSibling && cap.nextElementSibling.classList.contains('avis'))) { return; }
    var av = document.createElement('div'); av.className = 'avis'; av.hidden = true;
    window.avisDada(av, window.LLOC.data, !window.LLOC.tapada && 'zona');
    if (!av.hidden) { cap.parentNode.insertBefore(av, cap.nextSibling); }
  };
  var marca = function () {
    fitxa();
    var avisos = document.querySelectorAll('[data-avis-dada]');
    if (!avisos.length && !document.querySelector('[data-img]')) { return; }
    var pre = window.dadesPrecarregades && window.dadesPrecarregades('dades/actual.json');
    (pre || fetch('dades/actual.json').then(function (r) { return r.ok ? r.json() : null; })).then(function (a) {
      if (!a || !a.data) { return; }
      window.marcaReserva(a); window.dataImatge = a.data; window.marcaImatge(posa(a));
      try { localStorage.setItem(clau, JSON.stringify({ data: a.data, est: a.est ? { data: a.est.data } : null })); } catch (e) {}
    }).catch(function () { /* sense dades: el text de sempre */ });
  };
  // comu.js és al final de la pàgina: això es fa abans del primer dibuix
  if (document.body) { fitxa(); if (desat && desat.data) { posa(desat); } }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', marca); } else { marca(); }
})();
window.confianca = function (dataISO, visible, totaArea) {
  var C = window.CONFIANCA, dies = window.diesDes(dataISO), vis = visible == null ? null : Math.round(visible);
  var nivell = (vis != null && vis < C.minVisible) || dies > C.diesMitjana ? 'baixa' : (vis != null && vis < C.minAlta) || dies > C.diesAlta ? 'mitjana' : 'alta';
  var quan = dies === 0 ? 'Imatge d\'avui' : dies === 1 ? 'Imatge d\'ahir' : 'Imatge de fa ' + dies + ' dies';
  var motiu = nivell === 'alta' ? 'Confiança alta: imatge de 5 dies o menys i almenys el 70\u00a0% de la zona visible.' :
    nivell === 'mitjana' ? (dies > C.diesAlta ? 'Confiança mitjana: la imatge té de 6 a 10 dies i la neu pot haver canviat.' :
      'Confiança mitjana: els núvols tapaven més del 30\u00a0% de la zona; la part tapada s\'estima.') :
    (vis != null && vis < C.minVisible ? 'Confiança baixa: es veia menys de la meitat de la zona; la resta s\'estima.' :
      'Confiança baixa: la imatge té més de 10 dies i la neu pot haver canviat molt.');
  var el = document.createElement('a');
  el.className = 'confianca ' + nivell;
  el.href = 'com-funciona.html#confianca';
  el.title = motiu + ' Toca per veure com es decideix.';
  el.textContent = nivell === 'alta' ? 'Confiança alta' : nivell === 'mitjana' ? 'Confiança mitjana' : 'Confiança baixa';
  var visText = vis == null ? '' : vis + (totaArea ? ' % de l\'àrea visible' : window.regio === 'andorra' ? ' % de la parròquia visible' : ' % de la zona visible');
  return { nivell: nivell, dies: dies, visible: vis, quan: quan, visText: visText, element: el,
    // Omple un element amb «Imatge de fa N dies · N % visible» i l'etiqueta (trossos separats perquè es tradueixin sols)
    pinta: function (dest) {
      dest.textContent = '';
      dest.appendChild(document.createTextNode(quan));
      if (visText) { dest.appendChild(document.createTextNode(' · ')); dest.appendChild(document.createTextNode(visText)); }
      dest.appendChild(document.createTextNode(' '));
      dest.appendChild(el);
    } };
};

// 4. Capa de neu dels mapes, lleugera per al mòbil: a vista general es fa servir una sola imatge
//    (dades/mapa_neu_capa.png) i, només en apropar-s'hi, les peces de 20 m que queden a la vista. De lluny, amb la neu blanca,
//    n'hi ha prou amb la reduïda (capes.neu_lluny, scripts/neu_blanca.py): sis vegades menys memòria que la sencera. En blau, la
//    mateixa cosa si n'hi ha (capes.neu_lluny_blau). La neu de les altres regions va en franges (capes.lluny_parts), i només es
//    baixen les que es veuen: a la portada, en un mòbil, de l'Aragó i de Luchon a Navarra només en surt l'extrem de llevant.
//    op.sencera: la pàgina ja ha demanat la sencera, i la reduïda seria una altra descàrrega.
//    capa.color('blanc' | 'blau'): sobre l'ortofoto la neu es pinta blanca (la neu de debò és blanca) amb una vora fosca
//    fina; sobre els mapes topogràfics, blava. Les imatges no es tornen a calcular: es canvien només els colors de la
//    paleta del PNG al navegador (pngNeuBlanca), i cada peça es converteix només quan cal mostrar-la.
var NEU_BLANCA = {};
var CRC_TAULA = (function () {
  var t = new Uint32Array(256);
  for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) { c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } t[n] = c >>> 0; }
  return t;
})();
function crc32(b, ini, fi) {
  var c = 0xFFFFFFFF;
  for (var i = ini; i < fi; i++) { c = CRC_TAULA[(c ^ b[i]) & 0xFF] ^ (c >>> 8); }
  return (c ^ 0xFFFFFFFF) >>> 0;
}
// Torna (una promesa d')un URL blob amb la mateixa imatge però la neu blanca: el blau de neu passa a blanc opac i el
// blau clar de les clapes a blanc mig transparent. On no es veia el terreny no s'hi pinta res. null si no es pot.
// Hi falta una part de la imatge? actual: dades/actual.json; zona: nom, o tota l'àrea
// Si una imatge més nova només cobreix l'est (actual.est, scripts/est.py), les zones que hi surten senceres en porten la xifra, el mapa
// i la data. vistaZona dona l'actual.json tal com l'ha de veure una zona o un lloc d'aquella zona (a la portada ja hi és, a la capçalera
// d'index.html: allà no pot esperar aquest fitxer); mapaDeZona, la capa de neu: la de l'est és la sencera amb aquelles zones canviades
window.vistaZona = window.vistaZona || function (a, zona) {
  var e = a && a.est, z = e && (e.zones || {})[zona];
  return z ? Object.assign({}, a, { data: z.data || e.data, zones: Object.assign({}, a.zones, e.zones), base: a }) : a;   // z.data: a les altres regions, cada zona pot ser d'un dia (scripts/parcials_regio.py)
};
// dades/llocs.json porta tots els llocs amb la imatge de tota l'àrea i, a «est», el que canvia als de les zones de l'est (scripts/llocs.py,
// amb_est). llocsVista els ajunta: aquells llocs porten la seva data a c.data
window.llocsVista = window.llocsVista || function (d) {
  if (!d || !d.est) { return d; }
  var r = Object.assign({}, d);
  ['cims', 'estacions', 'refugis', 'rutes'].forEach(function (k) {
    var e = d.est[k]; if (!e || !d[k]) { return; }
    r[k] = Object.assign({}, d[k]);
    Object.keys(e).forEach(function (i) {
      var b = d[k][i]; if (!b) { return; }
      r[k][i] = Object.assign({}, b, e[i], e[i].corba && b.corba ? { corba: Object.assign({}, b.corba, e[i].corba) } : null);
    });
  });
  return r;
};
window.mapaDeZona = function (a, zona) { var e = a && a.est; return e && e.mapa && (e.zones || {})[zona] ? e.mapa : a && a.mapa; };
window.partNoVista = function (actual, zona) {
  var z = ((actual || {}).zones || {})[zona || 'Tota l\'àrea'];
  return !!z && z.pct_sense_dades >= 5;
};
window.pngNeuBlanca = function (url) { return window.pngNeuColor(url, [255, 255, 255], 255, 150); };
// El mateix amb qualsevol color per a la neu (rgb, opacitat 0-255) i opacitat de les clapes (del mateix color).
// rgb null: la neu es queda blava i només es treu el color d'on no es veia el terreny. El PNG el conserva: el llegeixen
// punt.js, ruta.js i el 3D per saber que allà no es veia, que no vol dir que no hi hagi neu.
// partNoVista (a sota) decideix quan les pàgines ho diuen en paraules.
// El timelapse de la portada la fa servir per pintar la neu en cian, com el comparador «Abans i ara».
window.pngNeuColor = function (url, rgb, alfaNeu, alfaClapes) {
  var clau = url + '|' + (rgb || []).join(',') + ',' + alfaNeu + ',' + alfaClapes;
  if (NEU_BLANCA[clau]) { return NEU_BLANCA[clau]; }
  var pre = window.preNeu && window.preNeu[url];
  if (pre) { delete window.preNeu[url]; }   // el cos d'una resposta només es pot llegir una vegada
  NEU_BLANCA[clau] = (pre || fetch(url)).then(function (r) { return r.ok ? r.arrayBuffer() : null; }).then(function (buf) {
    if (!buf || !window.Blob || !window.URL) { return null; }
    var b = new Uint8Array(buf), dv = new DataView(buf), p = 8, trossos = [], plte = null, trns = null;
    while (p + 8 <= b.length) {
      var llarg = dv.getUint32(p), tipus = String.fromCharCode(b[p + 4], b[p + 5], b[p + 6], b[p + 7]);
      var t = { tipus: tipus, ini: p, fi: p + 12 + llarg, dades: b.subarray(p + 8, p + 8 + llarg) };
      trossos.push(t);
      if (tipus === 'PLTE') { plte = t; } else if (tipus === 'tRNS') { trns = t; }
      p = t.fi;
      if (tipus === 'IEND') { break; }
    }
    if (!plte) { return null; }   // no és un PNG de paleta: es queda blava
    var n = plte.dades.length / 3, pal = new Uint8Array(plte.dades), alfa = new Uint8Array(n), canvi = false;
    for (var i = 0; i < n; i++) { alfa[i] = trns && i < trns.dades.length ? trns.dades[i] : 255; }
    for (i = 0; i < n; i++) {
      var R = pal[i * 3], G = pal[i * 3 + 1], B = pal[i * 3 + 2];
      if (alfa[i] < 20) { continue; }
      if (B > 150 && R < 90) { if (rgb) { pal.set(rgb, i * 3); alfa[i] = alfaNeu < 255 ? Math.round(alfa[i] * alfaNeu / 255) : 255; canvi = true; } }   // neu
      else if (B > 200 && R > 120 && R < 180) { if (rgb) { pal.set(rgb, i * 3); alfa[i] = alfaClapes; canvi = true; } }   // clapes
      else if (R > 150 && G > 120 && B < 140) { alfa[i] = 0; canvi = true; }   // no vist (núvol o fora de la imatge): sense color, s'hi veu el fons
    }
    if (!canvi) { return null; }
    var tros = function (tipus, dades) {
      var o = new Uint8Array(12 + dades.length), d = new DataView(o.buffer);
      d.setUint32(0, dades.length);
      for (var k = 0; k < 4; k++) { o[4 + k] = tipus.charCodeAt(k); }
      o.set(dades, 8);
      d.setUint32(8 + dades.length, crc32(o, 4, 8 + dades.length));
      return o;
    };
    var parts = [b.subarray(0, 8)];
    trossos.forEach(function (t) {
      if (t === trns) { return; }
      if (t === plte) { parts.push(tros('PLTE', pal), tros('tRNS', alfa)); return; }
      parts.push(b.subarray(t.ini, t.fi));
    });
    return URL.createObjectURL(new Blob(parts, { type: 'image/png' }));
  }).catch(function () { return null; });
  return NEU_BLANCA[clau];
};
// Fonts de les dades, amb el mateix text a tots els mapes i imatges (i18n/credits.json; sota els gràfics el posa scripts/credits.py).
//   window.credit('icgc-mapa', 's2')       HTML per a l'atribució d'una capa, en la llengua de la pàgina
//   window.credit.text('s2 xema')          «Fonts: …» sense enllaços, per a les imatges i els fitxers que es baixen (amb true, sense «Fonts:»)
//   window.credit.grafic(p, 's2 xema')     canvia les fonts d'un gràfic que en pot ensenyar de diferents
(function () {
  // credits:inici (ho escriu scripts/credits.py a partir de i18n/credits.json: no ho editis aquí)
  var FONTS = {
    "s2": ["https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice", "", "conté dades modificades de Copernicus Sentinel 2017–{any}", "contiene datos modificados de Copernicus Sentinel 2017–{any}", "contains modified Copernicus Sentinel data 2017–{any}"],
    "modis": ["https://doi.org/10.5067/MODIS/MOD10A1.061", "", "NASA MODIS (MOD10A1 i MYD10A1, NSIDC DAAC)", "NASA MODIS (MOD10A1 y MYD10A1, NSIDC DAAC)", "NASA MODIS (MOD10A1 and MYD10A1, NSIDC DAAC)"],
    "viirs": ["https://doi.org/10.5067/UAJGR7WVWDDI", "", "NASA VIIRS (NSIDC DAAC)"],
    "gibs": ["https://earthdata.nasa.gov/gibs", "", "imatges VIIRS de NASA GIBS (ESDIS)", "imágenes VIIRS de NASA GIBS (ESDIS)", "VIIRS imagery from NASA GIBS (ESDIS)"],
    "landsat": ["https://www.usgs.gov/information-policies-and-instructions/crediting-usgs", "", "Landsat, cortesia de l'U.S. Geological Survey", "Landsat, cortesía del U.S. Geological Survey", "Landsat, courtesy of the U.S. Geological Survey"],
    "era5": ["https://doi.org/10.24381/cds.e2161bac", "", "conté informació modificada del Copernicus Climate Change Service 2000–{any} (ERA5-Land)", "contiene información modificada del Copernicus Climate Change Service 2000–{any} (ERA5-Land)", "contains modified Copernicus Climate Change Service information 2000–{any} (ERA5-Land)"],
    "xema": ["https://analisi.transparenciacatalunya.cat/d/nzvn-apee", "", "Servei Meteorològic de Catalunya (XEMA)", "Servei Meteorològic de Catalunya (XEMA)", "Catalan Meteorological Service (XEMA)"],
    "icgc": ["https://www.icgc.cat/", "© ICGC, CC BY 4.0", "Institut Cartogràfic i Geològic de Catalunya (ICGC), CC BY 4.0"],
    "icgc-info": ["https://www.icgc.cat/", "", "Institut Cartogràfic i Geològic de Catalunya (ICGC)"],
    "omt": ["https://openmaptiles.org/", "", "© OpenMapTiles"],
    "cryopyr": ["https://doi.org/10.5281/zenodo.24463239", "", "CryoPyr"],
    "osm": ["https://www.openstreetmap.org/copyright", "", "© col·laboradors d'OpenStreetMap (ODbL)", "© colaboradores de OpenStreetMap (ODbL)", "© OpenStreetMap contributors (ODbL)"],
    "eox": ["https://cloudless.eox.at", "", "EOxCloudless by EOX IT Services GmbH"],
    "pnoa": ["https://www.scne.es/", "", "PNOA, CC BY 4.0 scne.es"],
    "dem": ["https://doi.org/10.5270/ESA-c5d3d65", "", "relleu Copernicus WorldDEM-30 © DLR e.V. 2010-2014 i © Airbus Defence and Space GmbH 2014-2018", "relieve Copernicus WorldDEM-30 © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018", "relief Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018"],
    "terrain": ["https://github.com/tilezen/joerd/blob/master/docs/attribution.md", "", "Terrain Tiles (EU-DEM, amb dades de Copernicus finançades per la Unió Europea)", "Terrain Tiles (EU-DEM, con datos de Copernicus financiados por la Unión Europea)", "Terrain Tiles (EU-DEM, using Copernicus data funded by the European Union)"],
    "mdt05": ["https://www.scne.es/", "", "MDT05, CC BY 4.0 scne.es"],
    "rgealti": ["https://geoservices.ign.fr/rgealti", "", "RGE ALTI, IGN-F (Licence Ouverte 2.0)"],
    "bdortho": ["https://geoservices.ign.fr/bdortho", "", "BD ORTHO 2024-2025, IGN-F (Licence Ouverte 2.0)"],
    "bdtopo": ["https://geoservices.ign.fr/bdtopo", "", "BD TOPO 2026, IGN-F (Licence Ouverte 2.0)"],
    "worldcover": ["https://esa-worldcover.org/en/data-access", "", "© ESA WorldCover 2021 (CC BY 4.0)"],
    "mf": ["https://meteo.data.gouv.fr/", "", "Météo-France (Licence Ouverte 2.0)"],
    "smn": ["https://www.meteo.ad/climatologia", "", "Servei Meteorològic Nacional d'Andorra", "Servicio Meteorológico Nacional de Andorra", "Andorran National Meteorological Service"],
    "aemet": ["https://www.aemet.es/es/nota_legal", "", "© AEMET"],
    "che": ["https://www.saihebro.com/", "", "Confederació Hidrogràfica de l'Ebre (SAIH)", "Confederación Hidrográfica del Ebro (SAIH)", "Ebro Hydrographic Confederation (SAIH)"],
    "fam": ["https://www.alberguesyrefugios.com/datosmeteo", "", "Federació Aragonesa de Muntanyisme (alberguesyrefugios.com)", "Federación Aragonesa de Montañismo (alberguesyrefugios.com)", "Aragonese Mountaineering Federation (alberguesyrefugios.com)"],
    "aca": ["https://analisi.transparenciacatalunya.cat/d/gn9e-3qhr", "", "Agència Catalana de l'Aigua", "Agència Catalana de l'Aigua", "Catalan Water Agency"],
    "p4e": ["https://app.projecte4estacions.com/", "", "© Projecte 4 Estacions, CC BY-NC-SA 4.0"],
    "otm": ["https://opentopomap.org/", "", "OpenTopoMap (CC BY-SA)"],
    "wmt": ["https://hiking.waymarkedtrails.org", "", "waymarkedtrails.org (CC BY-SA 3.0)"],
    "osnow": ["https://www.opensnowmap.org", "", "www.opensnowmap.org (CC BY-SA)"]
  }, GRUPS = {"icgc-mapa": ["icgc", "omt", "osm"], "icgc-orto": ["icgc", "eox", "pnoa"]};
  // credits:fi
  var L = Math.max(0, ['ca', 'es', 'en'].indexOf((document.documentElement.lang || 'ca').slice(0, 2)));
  // L'any de les últimes dades: els primers dies de gener encara és l'anterior
  // La sèrie d'Andorra comença un any abans que les altres
  if (window.regio === 'andorra') { for (var q = 2; q < 5; q++) { FONTS.s2[q] = FONTS.s2[q].replace('2017–', '2016–'); } }
  var ANY = String(new Date(Date.now() - 12 * 864e5).getFullYear());
  function claus(ks) {
    return [].concat.apply([], ks.join(' ').split(' ').map(function (k) { return GRUPS[k] || [k]; })).filter(function (k, i, t) { return FONTS[k] && t.indexOf(k) === i; });
  }
  function text(k, mapa) { return ((mapa && FONTS[k][1]) || FONTS[k][2 + L] || FONTS[k][2]).replace('{any}', ANY); }
  function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
  // Dues capes amb una font en comú (p. ex. OpenStreetMap, al mapa i als camins) no l'han de dir dos cops: Leaflet compta cada font per separat
  function unics() {
    var C = window.L && L.Control && L.Control.Attribution && L.Control.Attribution.prototype;
    if (!C || C.fontsSoltes) { return; }
    C.fontsSoltes = true;
    ['addAttribution', 'removeAttribution'].forEach(function (f) {
      var fa = C[f];
      C[f] = function (t) { String(t || '').split(/, (?=<a )/).forEach(function (x) { fa.call(this, x); }, this); return this; };
    });
  }
  window.credit = function () {
    unics();
    return claus([].slice.call(arguments)).map(function (k) {
      var t = text(k, true);
      return '<a href="' + FONTS[k][0] + '" target="_blank" rel="noopener">' + esc(t.charAt(0).toUpperCase() + t.slice(1)) + '</a>';
    }).join(', ');
  };
  window.credit.text = function (ks, sol) { return (sol ? '' : ['Fonts', 'Fuentes', 'Sources'][L] + ': ') + claus([ks]).map(function (k) { return text(k); }).join(' · '); };
  window.credit.grafic = function (p, ks) {
    if (!p) { return; }
    p.setAttribute('data-fonts', ks);
    p.innerHTML = '<a href="' + ['', 'es/', 'en/'][L] + 'com-funciona.html#dades">' + ['Fonts', 'Fuentes', 'Sources'][L] + '</a>: ' + claus([ks]).map(function (k) { return esc(text(k)); }).join(' · ');
  };
  function anys() { [].forEach.call(document.querySelectorAll('.cr-any'), function (e) { if (e.textContent !== ANY) { e.textContent = ANY; } }); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', anys); } else { anys(); }
})();

// El mapa de fons es veu en color, amb un vel gris translúcid a sobre perquè la neu (blanca o blava) ressalti (velFons).
// Fora de les zones nivoclimàtiques el vel és més fort: hi perd part del color i s'enfosqueix, perquè ressalti l'àmbit d'estudi.
// Un polígon del món amb un forat per zona, en dues capes entre el fons i la neu: una apaga el color (mix-blend-mode, estil.css)
// i l'altra l'enfosqueix. La neu ja ve retallada a les zones, i les zones, rutes i punts queden a sobre.
// gj: el GeoJSON de les zones; si no hi és, es baixa dades/zones.geojson.
window.velFons = function (mapa) {
  if (!mapa.getPane('fons-vel')) { mapa.createPane('fons-vel').style.zIndex = 340; }
  return L.polygon([[-85, -180], [85, -180], [85, 180], [-85, 180]], { pane: 'fons-vel', renderer: L.svg({ pane: 'fons-vel', padding: 1 }),
    className: 'fons-vel', stroke: false, fillOpacity: 1, interactive: false }).addTo(mapa);
};
// Botó de capes amb l'opció d'ortofoto de l'ICGC al costat del topogràfic (topo: la capa de fons ja posada). Si es passa
// la capa de neu, es pinta blanca sobre la foto i blava sobre el mapa (colorNeuSegonsFons). Torna la capa d'ortofoto.
window.opcioOrto = function (mapa, topo, neu) {
  var orto = (window.fonsNitid || L.tileLayer)('https://geoserveis.icgc.cat/servei/catalunya/mapa-base/wmts/orto/MON3857NW/{z}/{x}/{y}.png', { maxZoom: 18, attribution: window.credit('icgc-orto') });
  L.control.layers({ 'Topogràfic (ICGC)': topo, 'Ortofoto (ICGC)': orto }, {}, { collapsed: true }).addTo(mapa);
  if (neu && window.colorNeuSegonsFons) { window.colorNeuSegonsFons(mapa, neu, [orto]); }
  return orto;
};
window.mascaraAmbit = function (mapa, gj) {
  var grup = L.layerGroup().addTo(mapa);
  grup.addLayer(window.velFons(mapa));
  var pinta = function (g) {
    if (!g || !g.features) { return; }
    var anells = [[[-85, -180], [85, -180], [85, 180], [-85, 180]]];
    g.features.forEach(function (f) {
      var gm = f.geometry || {}, pols = gm.type === 'Polygon' ? [gm.coordinates] : gm.type === 'MultiPolygon' ? gm.coordinates : [];
      pols.forEach(function (pol) { anells.push(pol[0].map(function (c) { return [c[1], c[0]]; })); });
    });
    [['ambit-gris', 350], ['ambit-vel', 360]].forEach(function (c) {
      if (!mapa.getPane(c[0])) { mapa.createPane(c[0]).style.zIndex = c[1]; }
      // padding 1: el polígon cobreix tres vegades la vista, perquè en arrossegar el mapa no se'n vegin les vores
      grup.addLayer(L.polygon(anells, { pane: c[0], renderer: L.svg({ pane: c[0], padding: 1 }), className: c[0], stroke: false, fillOpacity: 1, interactive: false }));
    });
  };
  if (gj) { pinta(gj); }
  else {
    window.zonesGeoP = window.zonesGeoP || fetch('dades/zones.geojson').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    window.zonesGeoP.then(pinta);
  }
  return grup;
};
// Mapa base nítid a les pantalles HD sense fer esperar: primer les rajoles normals (poques, surten de seguida) i, quan ja
// s'han pintat i el navegador està lliure, a sobre les d'un nivell més de detall (4 vegades més rajoles). Mentre es mou el
// mapa, les HD esperen que s'aturi (updateWhenIdle); sota sempre hi ha les normals, així mai no es veu el mapa en blanc.
// Entre rajola i rajola no s'hi ha de veure cap ratlla: amb zooms o pantalles de mida no entera, si només es toquen, s'hi
// endevina el que hi ha a sota. Cadascuna fa mig píxel de més i tapa la vora de la del costat. Més a prop de l'últim nivell que
// hi ha, les rajoles s'amplien i aquest mig píxel creixeria amb elles (un graó a la foto): --vora el deixa en mig píxel de pantalla.
window.senseRatlles = function (capa) {
  // Sense arrodonir la posició de cada nivell a píxels sencers, com fa Leaflet: en fer zoom, la foto i la neu van juntes
  capa._setZoomTransform = function (nivell, centre, zoom) {
    var e = this._map.getZoomScale(zoom, nivell.zoom);
    L.DomUtil.setTransform(nivell.el, nivell.origin.multiplyBy(e).subtract(this._map._getNewPixelOrigin(centre, zoom)), e);
    var vora = e >= 2 ? 0.5 / Math.pow(2, Math.floor(Math.log2(e))) : 0.5;
    if (nivell.vora !== vora) { nivell.vora = vora; nivell.el.style.setProperty('--vora', vora + 'px'); }
  };
  var fa = capa._initTile;
  capa._initTile = function (t) {
    fa.call(capa, t);
    t.style.width = 'calc(' + t.style.width + ' + var(--vora, .5px))'; t.style.height = 'calc(' + t.style.height + ' + var(--vora, .5px))'; t.style.mixBlendMode = 'normal';
  };
  return capa;
};
window.fonsHD = function (url, op) {
  var base = window.senseRatlles(L.tileLayer(url, op));
  var hd = window.senseRatlles(L.tileLayer(url, L.extend({}, op, { detectRetina: true, updateWhenIdle: true, updateWhenZooming: false, keepBuffer: 1, attribution: '' })));
  var grup = L.layerGroup([base]);
  var espera = window.requestIdleCallback ? function (f) { window.requestIdleCallback(f, { timeout: 1500 }); } : function (f) { setTimeout(f, 300); };
  base.on('load', function () { grup.fire('load'); if (grup._map && !grup.hasLayer(hd)) { espera(function () { if (grup._map && !grup.hasLayer(hd)) { grup.addLayer(hd); } }); } });
  return grup;
};
// Fons de mapa nítid a qualsevol pantalla d'alta densitat (mòbil inclòs): primer les rajoles normals i, quan ja es veuen,
// les HD a sobre (fonsHD). Amb «estalvi de dades» o connexió lenta, només les normals.
// El topogràfic de l'ICGC ja ve en rajoles de 512 px (el doble de les que demana el mapa): és nítid tal com arriba. Demanar-ne
// a més les d'un nivell més eren uns 7 MB de més per mapa al mòbil, amb els noms a la meitat de mida.
window.fonsNitid = function (url, op) {
  var c = navigator.connection || {};
  var hd = !/\/topografic/.test(url) && (window.devicePixelRatio || 1) > 1.2 && !c.saveData && !/(^|-)2g|3g/.test(c.effectiveType || '');
  return hd ? window.fonsHD(url, op) : window.senseRatlles(L.tileLayer(url, op));
};
// Foto de fons pròpia de les altres regions, sobre l'ortofoto de l'ICGC (scripts/fons_regions.py explica per què). Només amb
// l'ortofoto posada; a Andorra, fins al zoom 13, perquè més a prop la de l'ICGC té més detall i la cobreix sencera.
window.fonsRegions = function (mapa, orto) {
  var carpeta = 'img/fons-regions/';
  return fetch(carpeta + 'llista.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (llista) {
    var Capa = L.TileLayer.extend({ _isValidTile: function (c) { return !!this.options.hi[c.z + '/' + c.x + '/' + c.y] && L.TileLayer.prototype._isValidTile.call(this, c); } });
    // «entorn»: tot el voltant, amb menys detall; «regions»: França i l'Aragó; «andorra»: només fins al zoom 13
    var capes = L.layerGroup(Object.keys(llista).map(function (nom, i) {
      var hi = {}, zs = Object.keys(llista[nom]).map(Number);
      zs.forEach(function (z) { llista[nom][z].forEach(function (t) { hi[z + '/' + t] = true; }); });
      return window.senseRatlles(new Capa(carpeta + nom + '/{z}/{x}/{y}.webp', { hi: hi, minNativeZoom: Math.min.apply(null, zs), maxNativeZoom: Math.max.apply(null, zs), maxZoom: nom === 'andorra' ? 13 : 18, zIndex: 5 + i, attribution: window.credit('s2') }));
    }));
    var posa = function () { if (mapa.hasLayer(orto)) { capes.addTo(mapa); } else { capes.remove(); } };
    mapa.on('baselayerchange', posa); posa();
    return capes;
  }).catch(function () { return null; });   // sense la foto pròpia, queda la de l'ICGC
};
// Foto de Sentinel-2 en color real de tot el Pirineu (img/foto-dia/, scripts/foto_dia.py): cada zona hi surt amb la imatge del dia
// de la seva neu. És una capa del mapa que no baixa res fins que s'activa. llista(): promesa de llista.json, amb la data de cada
// zona. Si no arriba, la capa fa l'avís «falla». Va per sobre del vel del fons i per sota de la neu, les zones i els punts.
window.fotoDia = function (mapa, op) {
  var carpeta = 'img/foto-dia/', grup = L.layerGroup([]), capa = null, opac = 1, p = null;
  if (!mapa.getPane('foto-dia')) { var pla = mapa.createPane('foto-dia'); pla.style.zIndex = 380; pla.style.pointerEvents = 'none'; }
  var Capa = L.TileLayer.extend({ _isValidTile: function (c) { return !!this.options.hi[c.z + '/' + c.x + '/' + c.y] && L.TileLayer.prototype._isValidTile.call(this, c); } });
  grup.llista = function () {
    p = p || fetch(carpeta + 'llista.json').then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); });
    p.catch(function () { p = null; });   // la propera vegada es torna a provar
    return p;
  };
  grup.on('add', function () {
    grup.llista().then(function (ll) {
      if (capa) { return; }
      var hi = {}, zs = Object.keys(ll.rajoles).map(Number);
      zs.forEach(function (z) { ll.rajoles[z].forEach(function (t) { hi[z + '/' + t] = true; }); });
      capa = window.senseRatlles(new Capa(carpeta + '{z}/{x}/{y}.webp?v=' + encodeURIComponent(ll.v), L.extend({ hi: hi, pane: 'foto-dia', opacity: opac,
        minNativeZoom: Math.min.apply(null, zs), maxNativeZoom: Math.max.apply(null, zs), maxZoom: 18 }, op)));
      grup.addLayer(capa);
    }).catch(function () { grup.fire('falla'); });
  });
  grup.setOpacity = function (o) { opac = o; if (capa) { capa.setOpacity(o); } return grup; };
  return grup;
};
// De quin dia és la foto a cada lloc, en HTML: primer el dia que surt a més zones. Una regió amb un sol dia es diu pel seu nom.
// nom(zona): el nom curt d'una zona del Pirineu català; data(iso): la data escrita.
window.fotoDia.text = function (ll, nom, data) {
  var REGIO = { andorra: 'Andorra', arago: 'Aragó', 'catalunya-nord-arieja': 'Catalunya Nord i Arieja', 'luchon-navarra': 'De Luchon a Navarra' };
  var dies = {}, n = {}, sp = function (t) { return '<span>' + t + '</span>'; };
  Object.keys(ll.dies).forEach(function (r) {
    var ds = Object.keys(ll.dies[r]);
    ds.forEach(function (d) {
      dies[d] = (dies[d] || []).concat(ds.length === 1 ? sp(REGIO[r] || r) : ll.dies[r][d].map(function (z) { return sp(REGIO[r] ? z : nom(z)); }));
      n[d] = (n[d] || 0) + ll.dies[r][d].length;
    });
  });
  return sp('Foto del satèl·lit:') + ' ' + Object.keys(dies).sort(function (a, b) { return n[b] - n[a] || (a < b ? 1 : -1); }).map(function (d) {
    return sp(data(d)) + ' (' + dies[d].join(', ') + ')';
  }).join(' · ') + '. ' + sp('Cada zona porta la foto del dia de la seva neu; si aquell dia era sota els núvols, la d\'una altra imatge.');
};
// Als mapes de prop, els noms del mapa es llegeixen a través de la neu: la capa va en un pla propi que es barreja amb el
// fons (estil.css, .leaflet-neu-noms-pane) en lloc de tapar-lo. Sota les línies i els punts. Torna el nom del pla.
window.planolNeu = function (mapa) {
  if (!mapa.getPane('neu-noms')) { var p = mapa.createPane('neu-noms'); p.style.zIndex = 390; p.style.pointerEvents = 'none'; }
  return 'neu-noms';
};
// op.noms: posa la neu en aquest pla (planolNeu)
// op.segueix: capa secundària, que va lligada a una altra amb afegeix() (la neu de les altres regions, neuRegions)
// Mentre dura un zoom (pessic, roda o vol), Leaflet torna a posar cada imatge a cada fotograma arrodonint-ne la posició i la
// mida a píxels sencers: les peces de neu ballaven, cadascuna pel seu compte, respecte de la foto i dels contorns. Aquí la
// imatge conserva la mida que tenia i es mou i s'escala tota sencera, sense arrodonir, com els contorns; en acabar, es torna
// a posar a mida. Serveix per a totes les imatges de tots els mapes. Prova: .github/scripts/prova_zoom_neu.py
window.zoomLlis = function () {
  var P = window.L && L.ImageOverlay && L.ImageOverlay.prototype;
  if (!P || P.segueixZoom) { return; }
  var events = P.getEvents, posa = P._reset;
  P.getEvents = function () {
    var e = events.call(this);
    e.zoom = this.segueixZoom; e.zoomend = this._reset;
    return e;
  };
  P._reset = function () {
    posa.call(this);
    this._zoomMida = this._map._zoom;   // el zoom de la mida que té ara la imatge
    this._image.style.willChange = '';
    this.triaNitidesa(this._zoomMida);
  };
  P.escala = function (centre, zoom) {
    var m = this._map;
    this._image.style.willChange = 'transform';   // el navegador escala la imatge ja pintada, sense tornar-la a pintar a cada fotograma
    this.triaNitidesa(zoom);
    L.DomUtil.setTransform(this._image, m.project(this._bounds.getNorthWest(), zoom).subtract(m._getNewPixelOrigin(centre, zoom)), m.getZoomScale(zoom, this._zoomMida));
  };
  P.segueixZoom = function () { this.escala(this._map._lastCenter || this._map.getCenter(), this._map._zoom); };
  P._animateZoom = function (e) { this.escala(e.center, e.zoom); };
  // Neu: de prop, els píxels de 20 m amb la vora neta. De lluny, on un píxel de la pantalla n'agafa més d'un (o gairebé),
  // suavitzada: triant-ne un de sol, a cada pas de zoom en sortia un de diferent i la neu espurnejava.
  P.triaNitidesa = function (zoom) {
    var im = this._image, m = this._map;
    if (!/capa-neu/.test(this.options.className) || !im.naturalWidth) { return; }
    var ample = m.project(this._bounds.getNorthEast(), zoom).x - m.project(this._bounds.getSouthWest(), zoom).x;
    var mode = this.suau || ample * (window.devicePixelRatio || 1) < im.naturalWidth * 2 ? 'auto' : '';
    if (im.style.imageRendering !== mode) { im.style.imageRendering = mode; }
  };
};
window.capaNeu = function (m, op) {
  window.zoomLlis();
  if (op && op.noms) { op = L.extend({}, op, { pane: 'neu-noms' }); }
  var v = '?v=' + encodeURIComponent(m.v || m.data);
  var general = L.imageOverlay(m.capes.neu + v, m.limits, op);
  var grup = L.featureGroup(), limits = L.latLngBounds(m.limits), mode = 'blau', segueix = !!(op && op.segueix), lligades = [], opacitat = null;
  var reduides = [], mogut = false;
  if (m.capes.neu_lluny && m.capes.lluny_px && !(op && op.sencera)) {
    reduides = (segueix && m.capes.lluny_parts || [{ fitxer: m.capes.neu_lluny, limits: m.limits, blau: m.capes.neu_lluny_blau }]).map(function (p) {
      var l = L.imageOverlay(p.fitxer + v, p.limits, op);
      l._urlBlanc = l._url; l._urlBlau = p.blau ? p.blau + v : null; l.suau = true;
      l.on('error', function () { reduides.forEach(function (x) { grup.removeLayer(x); }); reduides = []; bases = [general]; actualitza(); });   // si no arriba, la sencera
      return l;
    });
  }
  // Si la sencera no arriba, el mapa quedava sense neu i sense dir res, com si no n'hi hagués: ho diu l'avís del mapa (més avall, «neu-falla»)
  function avisa(nom, detall) { if (grup._map && !segueix) { grup._map.getContainer().dispatchEvent(new CustomEvent(nom, { bubbles: true, detail: detall })); } }
  general.on('error', function () { avisa('neu-falla', function () { general.setUrl(general._url); }); });
  grup.on('pintada', function () { avisa('neu-arriba'); });
  var bases = [general].concat(reduides);
  var peces = (m.capes.neu_parts || []).map(function (p) {
    var l = L.imageOverlay(p.fitxer + v, p.limits, op);
    return l;
  });
  // Una imatge només en relleva una altra quan ja és a la pantalla (descodificada i pintada): si no, entremig hi ha un moment sense neu
  bases.concat(peces).forEach(function (l) {
    l.on('add load', function () {
      var im = l.getElement(), url = l._url;
      l.pintada = false;
      if (!im || !im.complete || !im.naturalWidth) { return; }   // encara no ha arribat: ho torna a mirar quan arribi (load)
      if (l._map) { l.triaNitidesa(l._map._zoom); }
      (im.decode ? im.decode() : Promise.resolve()).catch(function () {}).then(function () {
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          if (l._map && l._url === url && !l.pintada) { l.pintada = l.vista = true; actualitza(); grup.fire('pintada'); }
        }); });
      });
    });
    l.on('remove', function () { l.pintada = false; });
    // Una imatge que no arriba deixava un requadre fi al mapa
    l.on('error', function () { var im = l.getElement(); if (im) { im.style.visibility = 'hidden'; } }).on('load', function () { l.getElement().style.visibility = ''; });
  });
  if (op && op.grup) { agrupa(); }
  bases.concat(peces).forEach(function (l) { l._urlPng = l._url; });
  // Versió blanca ja feta cada dia (scripts/neu_blanca.py): no cal canviar la paleta al navegador
  if (m.capes.neu_blanc) { general._urlBlanc = m.capes.neu_blanc + v; }
  (m.capes.neu_parts || []).forEach(function (p, i) { if (p.blanc) { peces[i]._urlBlanc = p.blanc + v; } });
  // op.grup: les peces van dins d'una caixa que porta l'opacitat, i cadascuna fa mig píxel de més. Si només es toquessin, entre
  // l'una i l'altra es veuria una ratlla fina del fons; i si se sobreposessin sense la caixa, una de més blanca.
  function agrupa() {
    var caixa = document.createElement('div'), opac = op.opacity == null ? 1 : op.opacity;
    caixa.className = 'neu-grup'; caixa.style.opacity = opac;
    bases.concat(peces).forEach(function (l) {
      var pla = l.getPane, mida = l._reset;
      l.options.opacity = 1;
      l.getPane = function () { var p = pla.call(l); if (caixa.parentNode !== p) { p.appendChild(caixa); } return caixa; };
      l._reset = function () {
        mida.call(l);
        // Al lloc exacte, sense arrodonir: així, en acabar un zoom, la neu no fa cap saltet
        var m = l._map, z = m._zoom, no = m.project(l._bounds.getNorthWest(), z), se = m.project(l._bounds.getSouthEast(), z), s = l._image.style;
        L.DomUtil.setPosition(l._image, no.subtract(m.getPixelOrigin()));
        s.width = se.x - no.x + 0.5 + 'px'; s.height = se.y - no.y + 0.5 + 'px';
      };
    });
    grup.setOpacity = function (o) { opacitat = o; caixa.style.opacity = o; lligades.forEach(function (l) { l.setOpacity(o); }); return grup; };
    grup.bringToFront = function () { if (caixa.parentNode) { caixa.parentNode.appendChild(caixa); } return grup; };
    grup.bringToBack = function () { if (caixa.parentNode) { caixa.parentNode.insertBefore(caixa, caixa.parentNode.firstChild); } return grup; };
  }
  // Posa a la capa l'URL del color triat. Torna false si encara s'està preparant.
  function prepara(l) {
    var url = mode === 'blau' ? l._urlBlau : l._urlBlanc;
    if (!url) {
      var clau = mode === 'blau' ? '_urlBlau' : '_urlBlanc', demanats = l._demanats = l._demanats || {};
      if (!demanats[clau]) {
        demanats[clau] = true;
        (mode === 'blau' ? window.pngNeuColor(l._urlPng, null) : window.pngNeuBlanca(l._urlPng)).then(function (u) { l[clau] = u || l._urlPng; actualitza(); });
      }
      return false;
    }
    if (l._url !== url) { l.setUrl(url); }
    return true;
  }
  function actualitza() {
    var mapa = grup._map;
    if (!mapa) { return; }
    var z = mapa.getZoom(), vista = mapa.getBounds();
    if (segueix && !vista.intersects(limits)) { return; }   // fora de la vista, no es baixa
    var ample = mapa.project(limits.getNorthEast(), z).x - mapa.project(limits.getSouthWest(), z).x;
    var ampleGeneral = (general.getElement() && general.getElement().naturalWidth) || 3000;
    var detall = peces.length && ample * Math.min(window.devicePixelRatio || 1, 2) > ampleGeneral * 1.2;
    var totes = true;
    peces.forEach(function (l) {
      if (detall && vista.intersects(l.getBounds())) {
        if (!prepara(l)) { totes = false; return; }
        if (!grup.hasLayer(l)) { grup.addLayer(l); }
        if (!l.pintada) { totes = false; }
      }
    });
    // La imatge general es manté a sota mentre les peces es carreguen. Si la reduïda ja ha sortit, fa el servei: no cal baixar la sencera
    // Marge del 20 %: a prop de la seva mida real, la reduïda ja perdia nitidesa a les vores de la neu en pantalles denses
    var petita = hiHaReduida() && (detall ? reduides.some(function (l) { return l.vista; }) && !general.vista : ample * (window.devicePixelRatio || 1) <= m.capes.lluny_px * 0.8);
    // Quan el mapa ja s'ha mogut, també les franges de mitja pantalla al voltant: en arrossegar-lo, la neu ja hi és
    var abast = mogut ? vista.pad(0.5) : vista;
    var base = petita ? reduides.filter(function (l) { return abast.intersects(l.getBounds()); }) : [general], aPunt = base.filter(prepara);
    if (detall && totes) { bases.forEach(function (l) { if (grup.hasLayer(l)) { grup.removeLayer(l); } }); return; }
    aPunt.forEach(function (l) { if (!grup.hasLayer(l)) { grup.addLayer(l); l.bringToBack(); } });
    // En allunyar-se, o en passar de la reduïda a la sencera, les que ja no toquen es treuen quan la que toca ja es veu
    if (base.every(function (l) { return l.pintada; })) {
      (petita ? [general] : reduides).forEach(function (l) { if (grup.hasLayer(l)) { grup.removeLayer(l); } });
      if (!detall) { peces.forEach(function (l) { if (grup.hasLayer(l)) { grup.removeLayer(l); } }); }
    }
  }
  function hiHaReduida() { return reduides.length > 0 && !!(mode === 'blanc' ? reduides[0]._urlBlanc : reduides[0]._urlBlau); }
  function enMoure() { if (!mogut) { mogut = true; actualitza(); } }
  function marca() { if (grup._map && !segueix) { grup._map.getContainer().classList.toggle('neu-blanca', mode === 'blanc'); } }
  grup.onAdd = function (mapa) { if (op && op.noms) { window.planolNeu(mapa); } L.FeatureGroup.prototype.onAdd.call(grup, mapa); mapa.on('zoomend moveend', actualitza).on('dragstart zoomstart', enMoure); marca(); actualitza(); lligades.forEach(function (l) { l.addTo(mapa); }); };
  grup.onRemove = function (mapa) { mapa.off('zoomend moveend', actualitza).off('dragstart zoomstart', enMoure); if (!segueix) { mapa.getContainer().classList.remove('neu-blanca'); } L.FeatureGroup.prototype.onRemove.call(grup, mapa); lligades.forEach(function (l) { l.remove(); }); };
  if (!(op && op.grup)) { grup.setOpacity = function (o) { opacitat = o; bases.concat(peces, lligades).forEach(function (l) { l.setOpacity(o); }); return grup; }; }
  grup.color = function (c) { mode = c === 'blanc' ? 'blanc' : 'blau'; marca(); actualitza(); if (!grup._map && !segueix && !hiHaReduida()) { prepara(general); } lligades.forEach(function (l) { l.color(mode); }); return grup; };
  grup.colorActual = function () { return mode; };
  // Lliga una altra capa de neu a aquesta: es veu, s'amaga i canvia de color i d'opacitat alhora
  grup.afegeix = function (l) {
    lligades.push(l); l.color(mode);
    if (opacitat != null) { l.setOpacity(opacitat); }
    if (grup._map) { l.addTo(grup._map); }
    return grup;
  };
  return grup;
};
// Contorns de les altres regions per als mapes: dades/regions_mapa.json, amb les coordenades com a diferències (scripts/contorns_regions.py,
// tira()). Torna el mateix que dades/regions.geojson, i si no arriba o no es pot llegir, baixa aquell
window.regionsMapa = function (carrega) {
  var K = 100000;
  function desfes(s) {
    var o = [], i = 0, x = 0, y = 0;
    function seguent() { var r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { x += seguent(); y += seguent(); o.push([x / K, y / K]); }
    return o;
  }
  return carrega('dades/regions_mapa.json').then(function (d) {
    return { type: 'FeatureCollection',
      features: d.features.map(function (f) { return { type: 'Feature', properties: f.p, geometry: { type: 'MultiPolygon', coordinates: f.g.map(function (pol) { return pol.map(desfes); }) } }; }),
      linies: d.linies.map(function (l) { return { type: 'Feature', properties: { retol: false }, geometry: { type: 'MultiLineString', coordinates: l.map(desfes) } }; }) };
  }).catch(function () { return carrega('dades/regions.geojson'); });
};
// Neu de les altres regions al mapa de la portada i de cada regió, lligada a la capa de neu de la mateixa pàgina.
// Només es dibuixa: cap xifra de la pàgina no les compta. gj: dades/regions.geojson, on «neu» diu quines en porten.
// Si les dades d'una regió no arriben, en queda el contorn. Promesa: les regions dibuixades, [{ nom, href, allaus, geometry, actual }].
// op.quan: promesa; les dades es demanen de seguida i les imatges esperen que es compleixi.
window.neuRegions = function (neu, gj, op) {
  return Promise.all((gj && gj.features || []).filter(function (f) { return f.properties.neu; }).map(function (f) {
    var r = f.properties;
    return fetch(r.href + 'dades/actual.json').then(function (x) { if (!x.ok) { throw new Error(x.status); } return x.text(); }).then(function (t) {
      var a = JSON.parse(t.replace(/"dades\//g, '"' + r.href + 'dades/')), m = a.mapa;   // els camins són relatius a la regió
      if (!m || !m.capes || !m.limits) { return null; }
      if (a.est && a.est.mapa) { m = a.est.mapa; }   // les zones de l'est amb una imatge més nova, com a la portada
      var posa = function () { neu.afegeix(window.capaNeu(m, L.extend({}, op, { segueix: true }))); };
      if (op.quan) { op.quan.then(posa); } else { posa(); }
      return { nom: r.nom, href: r.href, frase: r.frase, allaus: r.allaus, geometry: f.geometry, actual: a };
    }).catch(function () { return null; });
  })).then(function (l) { window.regionsNeu = l.filter(Boolean); return window.regionsNeu; });
};
// Regla única del color de la neu: blanca sobre una foto (l'ortofoto) i blava sobre els mapes. Si hi ha una imatge
// Sentinel-2 en color real a sobre (on la neu de debò ja es veu blanca), torna a ser blava perquè es distingeixi.
window.colorNeuSegonsFons = function (mapa, neu, fotos, imatgesReals) {
  var aplica = function () {
    var foto = fotos.some(function (f) { return mapa.hasLayer(f); });
    var real = (imatgesReals || []).some(function (f) { return mapa.hasLayer(f); });
    neu.color(foto && !real ? 'blanc' : 'blau');
  };
  mapa.on('baselayerchange overlayadd overlayremove', aplica);
  aplica();
  return aplica;
};

// Control de qualitat del gruix de neu de la XEMA (variable 38): treu només les lectures impossibles del sensor.
// punts: [{x: temps en ms, y: cm, v: true si el Meteocat ja l'ha validada (codi_estat 'V')}] ordenats per temps.
// Retorna una còpia sense les lectures dolentes; cada punt porta «b» = cm de desviació del sensor que se li han tret.
// Regla (Martí, 20 des. 2026): el gruix d'ara ha de ser el mateix que publica el Meteocat a meteo.cat (la lectura
// semihorària en brut), per això per defecte NO es corregeix la desviació del sensor ni se suavitza res.
// 0) Només amb {desviacio: true}: les lectures en brut de just abans i de just després d'un tram validat (2 h, fins a
//    4 lectures) que s'allunyen del tram en el mateix sentit 2 cm o més porten aquesta desviació del sensor, i es
//    resta a les lectures en brut (la del tram validat més proper, a 72 h com a molt). Les validades no es toquen mai.
// 1) Fora de rang: valors no numèrics, negatius (es posen a 0) i > 400 cm (com el filtre del servidor).
// 2) Pics: una lectura que s'allunya en el mateix sentit de la mediana de les lectures d'abans i de les d'després
//    (finestra de 3 h) més de 8 cm + 10 % del gruix es descarta. Una nevada real puja de mica en mica i es queda,
//    per això no la toca. A la vora de la sèrie (només hi ha lectures d'un costat) el marge és de 20 cm + 10 %.
// Per a sèries diàries, opcions {finestra: 3 * 86400000, marge: 15}.
// Cota de neu per mostrar: arrodonida a 50 m (l'error típic de l'ajust és de ~165 m, validacio.html), la mateixa regla
// que «Avui al Pirineu» (resposta.js) i la crònica (cronica.py). Les dades i els CSV la guarden al metre.
window.cota50 = function (v) { return v == null ? v : Math.round(v / 50) * 50; };

// Gruix de neu de la XEMA (variable 38) en cm. L'API del Meteocat dona mil·límetres fins al 14-11-2021 i centímetres
// des del 15-11-2021 a les 00:00 UTC (Ulldeter passa de 190 a 19 aquella mitjanit). data: text ISO en UTC, Date o ms.
window.gruixCm = function (valor, data) {
  if (valor == null || valor === '') { return NaN; }
  var t = typeof data === 'string' ? Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(data) ? data : (data.length > 10 ? data + 'Z' : data)) : +data;
  return t < Date.UTC(2021, 10, 15) ? Number(valor) / 10 : Number(valor);
};

// Altitud d'una estació del catàleg de la XEMA, en metres. El 28-12-2026 la font va perdre el punt decimal (Núria, «19710»): per sobre
// de la Pica d'Estats (3.143 m) es desfà. Serveix per a les estacions amb gruix, totes de més de 315 m. En Python: scripts/altitud_xema.py
window.altXema = function (v) { var z = v == null || v === '' ? NaN : Number(v); while (z > 3150) { z /= 10; } return Math.round(z); };

window.netejaGruix = function (punts, op) {
  op = op || {};
  var F = op.finestra || 3 * 3600000, M = op.marge == null ? 8 : op.marge, MV = op.margeVora || 20, MAX = op.max || 400;
  var p = punts.filter(function (q) { return isFinite(q.y) && q.y <= MAX; })
    .map(function (q) { return { x: q.x, y: Math.max(0, q.y), v: !!q.v, b: 0 }; });
  function mediana(v) { v.sort(function (a, b) { return a - b; }); var n = v.length; return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; }
  // 0) Desviació del sensor respecte dels trams validats
  var trams = [], i = 0, H2 = 2 * 3600000;
  while (op.desviacio && i < p.length) {
    if (!p[i].v) { i++; continue; }
    var i0 = i; while (i < p.length && p[i].v) { i++; }
    var i1 = i - 1, j, abans = [], despres = [];
    if (i1 - i0 < 3) { continue; }
    for (j = i0 - 1; j >= 0 && !p[j].v && abans.length < 4 && p[i0].x - p[j].x <= H2; j--) { abans.push(p[j].y); }
    for (j = i1 + 1; j < p.length && !p[j].v && despres.length < 4 && p[j].x - p[i1].x <= H2; j++) { despres.push(p[j].y); }
    if (abans.length < 2 || despres.length < 2) { continue; }
    var dA = mediana(abans) - mediana(p.slice(i0, Math.min(i1, i0 + 3) + 1).map(function (q) { return q.y; }));
    var dD = mediana(despres) - mediana(p.slice(Math.max(i0, i1 - 3), i1 + 1).map(function (q) { return q.y; }));
    var b = dA * dD > 0 && Math.min(Math.abs(dA), Math.abs(dD)) >= 2 ? (dA > 0 ? 1 : -1) * Math.round(Math.min(Math.abs(dA), Math.abs(dD))) : 0;
    trams.push({ a: p[i0].x, z: p[i1].x, b: b });
  }
  if (trams.length) {
    p.forEach(function (q) {
      if (q.v) { return; }
      var millor = null, dm = 72 * 3600000;
      trams.forEach(function (t) { var d = q.x < t.a ? t.a - q.x : q.x - t.z; if (d <= dm) { dm = d; millor = t; } });
      if (millor && millor.b) { var y = Math.max(0, q.y - millor.b); q.b = q.y - y; q.y = y; }
    });
  }
  var dolent = p.map(function (q, i) {
    if (q.v) { return false; }
    var abans = [], despres = [], j;
    for (j = i - 1; j >= 0 && q.x - p[j].x <= F; j--) { abans.push(p[j].y); }
    for (j = i + 1; j < p.length && p[j].x - q.x <= F; j++) { despres.push(p[j].y); }
    var a = abans.length >= 2 ? mediana(abans) : null, d = despres.length >= 2 ? mediana(despres) : null;
    if (a != null && d != null) {
      var da = q.y - a, dd = q.y - d, m = M + 0.1 * Math.max(a, d);
      return (da > m && dd > m) || (da < -m && dd < -m);
    }
    var r = a != null ? a : d;
    return r != null && Math.abs(q.y - r) > MV + 0.1 * r;
  });
  return p.filter(function (q, i) { return !dolent[i]; });
};
// Gruix «d'ara» d'una estació a partir de la sèrie neta (netejaGruix): l'última lectura bona, la mateixa que
// mostra el Meteocat a meteo.cat (abans era la mediana de les 3 últimes i quedava enrere quan nevava o es fonia).
// Retorna {x: hora de l'última lectura, y: cm, v: validada, b: desviació del sensor treta} o null.
window.gruixAra = function (s) {
  var u = s && s[s.length - 1];
  return u ? { x: u.x, y: u.y, v: !!u.v, b: u.b || 0 } : null;
};
// Consulta curta (d'uns 2 s) a les dades obertes de la Generalitat; torna el JSON. Mesurat el 29-12-2026: en les estones dolentes,
// de cada 10 consultes entre 3 i 5 tarden més de 40 s, i les altres van com sempre. El servidor només parla HTTP/1.1: el navegador hi
// té sis connexions, i cada consulta penjada n'ocupa una fins als 20 s i fa esperar les bones. Per això, si no contesta, es torna a
// demanar al cap de 4, 9 i 15 s. La primera es deixa oberta fins al final, per si el servidor va lent però contesta, i en total n'hi
// ha tres d'obertes com a molt. Val la primera que contesti; si no ho fa cap en 25 s, és un error.
// La resposta que ja ha començat a arribar no es talla per lenta que sigui la connexió, però sí si passa 10 s sense portar res de nou:
// aleshores, o si arriba malmesa, es torna a demanar un sol cop.
// Només per a consultes curtes: una de llarga (una temporada sencera) es tallaria a mig fer.
window.insisteix = function (url) {
  var ESPERA = [4000, 5000, 6000], TOT = 25000, MUT = 10000;
  function llegeix(r, c) {   // el cos, a mesura que arriba
    if (!r.body || !r.body.getReader || !window.TextDecoder) { return r.json(); }
    var lector = r.body.getReader(), d = new TextDecoder(), t = '', mut;
    function mes() {
      clearTimeout(mut); mut = setTimeout(function () { c.abort(); }, MUT);
      return lector.read().then(function (x) { if (x.done) { return JSON.parse(t + d.decode()); } t += d.decode(x.value, { stream: true }); return mes(); });
    }
    return mes().then(function (j) { clearTimeout(mut); return j; }, function (e) { clearTimeout(mut); throw e; });
  }
  return new Promise(function (ok, ko) {
    var vius = [], n = 0, errors = 0, fet = false, seguent, fi;
    function limit() { fi = setTimeout(function () { acaba(new Error('sense resposta')); }, TOT); }
    function atura(bo) { clearTimeout(seguent); clearTimeout(fi); fi = 0; vius.forEach(function (c) { if (c !== bo) { c.abort(); } }); vius = bo ? [bo] : []; }
    function acaba(e) { fet = true; atura(); ko(e); }
    function prova() {
      clearTimeout(seguent);
      if (vius.length > 2) { vius.splice(1, 1)[0].abort(); }
      var c = new AbortController(), op = { signal: c.signal };
      if (n) { op.cache = 'no-store'; }   // si no, Chrome la deixa a la cua darrere de la mateixa consulta penjada
      vius.push(c);
      if (n < ESPERA.length) { seguent = setTimeout(prova, ESPERA[n]); }
      n++;
      window.fetch(url, op).then(function (r) {
        if (fet || vius.indexOf(c) < 0) { return; }
        if (!r.ok) { throw new Error(r.status); }
        atura(c);   // ha començat a contestar: les altres ja no calen, i només es mira que no s'encalli
        return llegeix(r, c).then(function (j) { fet = true; ok(j); });
      }).catch(function (e) {
        var i = vius.indexOf(c);
        if (fet || i < 0) { return; }   // l'hem deixada anar nosaltres
        vius.splice(i, 1);
        if (++errors > 1) { acaba(e); } else if (!vius.length) { if (!fi) { limit(); } prova(); }   // un error, un altre intent de seguida; dos, prou
      });
    }
    limit(); prova();
  });
};
// Lectures de gruix (variable 38) des de «desde» (Date o ms) fins ara, ordenades per hora: de totes les estacions o només de
// l'estació «codi». El servidor de dades obertes té estones molt lentes: amb la imatge del satèl·lit de fa dues setmanes (13.000
// files) s'ha vist tardar 40-60 s, i com que les crides a fora es tallen als 20 s, la portada es quedava sense «Gruix ara», sense
// els cercles del mapa i sense el mapa de gruix. Per això es demanen per trossos, tots alhora:
//  · el dels últims 4 dies (des de mitjanit UTC), el mateix per a tots els blocs: qui només vol el gruix d'ara no espera la resta;
//  · els d'abans, de 4 dies com a molt. Són lectures ja passades: es tornen a fer servir mentre la pàgina és oberta.
// Cada tros es demana amb insisteix(). O hi són tots els trossos o és un error: mai una sèrie amb un forat que no se sàpiga.
(function () {
  var API = 'https://analisi.transparenciacatalunya.cat/resource/nzvn-apee.json?', DIA = 86400000, TROS = 4 * DIA, desats = {};
  function text(ms) { return new Date(ms).toISOString().slice(0, 19); }
  function demana(a, b, codi) {
    var ta = text(a), tb = b && text(b), q = { $select: 'codi_estacio, valor_lectura, data_lectura, codi_estat',
      $where: "codi_variable='38' AND data_lectura >= '" + ta + "'" + (b ? " AND data_lectura < '" + tb + "'" : '') + (codi ? " AND codi_estacio='" + codi + "'" : ''),
      $order: 'data_lectura', $limit: 50000 };
    return window.insisteix(API + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&'))
      .then(function (files) { return files.filter(function (l) { return l.data_lectura >= ta && (!tb || l.data_lectura < tb); }); });   // cada lectura, en un sol tros
  }
  function tros(a, b, codi) {   // b null: fins ara, i es comparteix 2 minuts
    var clau = a + '|' + b + '|' + (codi || ''), d = desats[clau];
    if (d && (b || Date.now() - d.t < 120000)) { return d.p; }
    d = desats[clau] = { t: Date.now(), p: demana(a, b, codi) };
    d.p.catch(function () { if (desats[clau] === d) { delete desats[clau]; } });
    return d.p;
  }
  window.lecturesGruix = function (desde, codi) {
    var ini = Math.floor(+desde / 1000) * 1000, prop = Math.floor((Date.now() - TROS) / DIA) * DIA, p = [];
    for (var a = ini; a < prop; a += TROS) { p.push(tros(a, Math.min(a + TROS, prop), codi)); }
    p.push(tros(prop, null, codi));
    return Promise.all(p).then(function (r) { r = [].concat.apply([], r); return ini <= prop ? r : r.filter(function (l) { return l.data_lectura >= text(ini); }); });
  };
})();
// Gruix de la XEMA en directe: el Meteocat publica una lectura cada 30 minuts (arriba a les dades obertes entre 20 i 50
// minuts després). Cada bloc que mostra el gruix d'ara s'hi apunta amb xemaViu(fn) i fn es torna a cridar cada 10 minuts
// mentre la pàgina és visible, i en tornar-hi (app en segon pla, una altra pestanya) si fa 10 minuts o més. Així una
// pàgina oberta estona no es queda amb el gruix de quan es va obrir.
(function () {
  var fns = [], darrera = Date.now(), CADA = 10 * 60000;
  function refresca() {
    if (document.hidden || !navigator.onLine || Date.now() - darrera < CADA) { return; }
    darrera = Date.now();
    fns.forEach(function (fn) { try { fn(); } catch (e) { /* un bloc que falla no atura els altres */ } });
  }
  window.xemaViu = function (fn) { if (typeof fn === 'function') { fns.push(fn); } };
  setInterval(refresca, 60000);
  document.addEventListener('visibilitychange', refresca);
  window.addEventListener('online', refresca);
})();

// Comptador de visites amb GoatCounter (sense galetes ni dades personals; no cal avís de consentiment).
// Només compta a la web publicada. El total es mostra discretament al peu de pàgina.
(function () {
  if (location.hostname !== 'laneuenxifres.cat') { return; }
  var BASE = 'https://nivomarti.goatcounter.com';
  // Una pàgina preparada per endavant (en tocar l'enllaç) només compta si de debò s'obre
  var compta = function () {
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://gc.zgo.at/count.js';
    s.setAttribute('data-goatcounter', BASE + '/count');
    document.head.appendChild(s);
  };
  if (document.prerendering) { document.addEventListener('prerenderingchange', compta, { once: true }); } else { compta(); }

  var peu = document.querySelector('footer');
  if (!peu || !window.fetch) { return; }
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var mot = { ca: 'visites', es: 'visitas', en: 'visits' }[lang] || 'visites';
  fetch(BASE + '/counter/TOTAL.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    var n = d && parseInt(String(d.count).replace(/\D/g, ''), 10);
    if (!n) { return; }
    var el = document.createElement('div');
    el.className = 'visites';
    el.setAttribute('translate', 'no');
    el.textContent = n.toLocaleString(lang === 'en' ? 'en-GB' : lang + '-ES') + ' ' + mot;
    peu.appendChild(el);
  }).catch(function () {});
})();

// Salut del web: quins errors i quina lentitud troben els visitants. Només s'envien etiquetes d'una llista tancada (pàgina,
// iPhone/Android/ordinador, i «be/regular/malament» o el fitxer i la línia de l'error); cap text, cap mesura exacta i cap
// identificador. El servidor (salut-servidor/) només en suma comptadors per dia. Amb SALUT buit no s'envia res.
// Per activar-ho: salut-servidor/LLEGEIX-ME.md (inclou el text de privacitat que ha d'entrar en el mateix canvi).
(function () {
  var SALUT = '';
  if (!SALUT || location.hostname !== 'laneuenxifres.cat' || navigator.webdriver || !navigator.sendBeacon) { return; }
  var parts = location.pathname.replace(/^\/(es|en)\//, '/').split('/').filter(Boolean), ua = navigator.userAgent;
  var pag = parts.length > 1 ? parts[0] : (parts[0] || 'index').replace(/\.html$/, '');
  if (['index', 'muntanya', 'clima', 'hidrologia', 'neu3d', 'laboratori', 'validacio', 'cronica', 'com-funciona', 'postals', 'premsa', 'sobre', 'sortida',
    'full-sortida', 'panell', 'butlleti', 'widget', 'cims', 'estacions', 'refugis', 'rutes'].indexOf(pag) < 0) { pag = 'altres'; }
  var sis = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(ua) ? 'android' : 'ordinador';
  function envia(o) { o.p = pag; o.s = sis; try { navigator.sendBeacon(SALUT, JSON.stringify(o)); } catch (e) { /* mesurar no ha de fer fallar res */ } }

  // Errors: com a molt 3 de diferents per pàgina vista, i només dels nostres fitxers (no de les extensions del navegador)
  var vistos = [];
  function error(nom, url, linia) {
    var u; try { u = new URL(url); } catch (e) { return; }
    if (u.origin !== location.origin) { return; }
    var fitxer = u.pathname.slice(1) || 'index.html', v = /^\?v=[0-9a-z]{1,10}$/.test(u.search) ? u.search : '';
    var clau = (String(nom).toLowerCase().replace(/[^a-z]/g, '').slice(0, 20) || 'error') + '@' + fitxer.toLowerCase().slice(0, 60) + v + ':' + (linia || 0);
    if (vistos.length >= 3 || vistos.indexOf(clau) >= 0) { return; }
    vistos.push(clau); envia({ e: clau });
  }
  // Avisos del navegador que no són cap error nostre (els mateixos que ignora .github/scripts/fum.py)
  var ignora = /ViewTransition|Transition was|ResizeObserver loop|Script error/;
  window.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t !== window && (t.src || t.href)) {     // un fitxer del web que no es baixa; sense connexió no és cap error
      if (navigator.onLine !== false && /^(SCRIPT|LINK|IMG)$/.test(t.tagName)) { error('nobaixa', t.src || t.href, 0); }
    } else if (e.filename && !ignora.test(e.message)) { error(e.error && e.error.name || 'error', e.filename, e.lineno); }
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason, on = r && r.stack && !ignora.test(r.message) && r.name !== 'AbortError' && /(https?:\/\/[^\s()]+?):(\d+):\d+/.exec(r.stack);
    // Una font externa que falla ja es diu a la pàgina: aquí només compten els errors del codi
    if (on && !/fetch|network|load failed|cancel/i.test(r.message)) { error(r.name, on[1], on[2]); }
  });

  // Velocitat, amb els llindars de Google (web.dev/vitals): quan surt el contingut principal, quant triga a respondre un toc i si la pàgina salta
  var lcp = null, inp = null, cls = 0, tros = 0, t0 = 0, t1 = 0, hiHaCls = false, fet = document.visibilityState === 'hidden';
  function mira(tipus, fes, mes) {
    try { new PerformanceObserver(function (l) { l.getEntries().forEach(fes); }).observe(Object.assign({ type: tipus, buffered: true }, mes)); return true; } catch (e) { return false; }
  }
  var ini = 0; try { ini = performance.getEntriesByType('navigation')[0].activationStart || 0; } catch (e) { /* Safari antic */ }
  mira('largest-contentful-paint', function (x) { lcp = Math.max(0, x.startTime - ini); });
  mira('event', function (x) { if (x.interactionId) { inp = Math.max(inp || 0, x.duration); } }, { durationThreshold: 40 });
  mira('first-input', function (x) { inp = Math.max(inp || 0, x.duration); });
  hiHaCls = !!(window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).indexOf('layout-shift') >= 0) && mira('layout-shift', function (x) {
    if (x.hadRecentInput) { return; }
    if (x.startTime - t1 < 1000 && x.startTime - t0 < 5000) { tros += x.value; } else { tros = x.value; t0 = x.startTime; }
    t1 = x.startTime; cls = Math.max(cls, tros);
  });
  function nota(v, be, regular) { return v <= be ? 'be' : v <= regular ? 'regular' : 'malament'; }
  function tanca() {
    if (fet || document.visibilityState !== 'hidden') { return; }
    fet = true;
    var o = {};
    if (lcp != null) { o.lcp = nota(lcp, 2500, 4000); }
    if (inp != null) { o.inp = nota(inp, 200, 500); }
    if (hiHaCls && lcp != null) { o.cls = nota(cls, 0.1, 0.25); }
    if (o.lcp || o.inp) { envia(o); }
  }
  document.addEventListener('visibilitychange', tanca);
})();

// Mòbil: el menú de pàgines llisca en una fila; posa la pàgina actual a la vista
(function () {
  var fila = document.querySelector('nav .pagines'), act = fila && fila.querySelector('[aria-current="page"]');
  if (act && act.closest('.menu-grup')) { act = act.closest('.grup'); }
  // Al mode app del mòbil el menú de dalt no es veu (hi ha la barra de pestanyes): no cal mesurar-lo
  if (window.matchMedia('(max-width: 700px)').matches) { return; }
  if (!act || fila.scrollWidth <= fila.clientWidth) return;
  fila.scrollLeft = Math.max(0, act.offsetLeft - fila.offsetLeft - 16);
})();

// Data d'actualització de les dades al peu de cada pàgina (llegida del fitxer de dades de la pàgina)
(function () {
  var el = document.getElementById('dades-act');
  if (!el || !window.fetch) { return; }
  var peu = el.closest('footer');
  var url = (peu && peu.getAttribute('data-dades')) || 'dades/actual.json';
  var camp = (peu && peu.getAttribute('data-camp')) || 'actualitzat';
  // Només quan el peu s'acosta a la pantalla: el fitxer pot ser gran (resum.json, serie.json) i no ha de competir amb la càrrega
  var vist = function (fes) {
    if (!peu || !('IntersectionObserver' in window)) { return fes(); }
    var io = new IntersectionObserver(function (e) { if (e.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fes(); } }, { rootMargin: '600px 0px' });
    io.observe(peu);
  };
  vist(function () { fetch(url).then(function (r) { return r.json(); }).then(function (d) {
    var s = d && d[camp]; if (!s) { return; }
    var dt = new Date(s); if (isNaN(dt)) { return; }
    var lang = document.documentElement.lang || 'ca';
    el.textContent = dt.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' });
    var ab = el.previousSibling; if (ab && ab.nodeType === 3 && window.elDia('el', el.textContent).charAt(0) === 'l') { ab.nodeValue = ab.nodeValue.replace(/ el $/, ' l\''); }   // «Dades revisades l'1 de gener»
    el.setAttribute('datetime', dt.toISOString());
    el.title = dt.toLocaleString(lang, { dateStyle: 'long', timeStyle: 'short' });
    // La data porta a l'estat de totes les dades (què s'ha actualitzat i què no), amb el prefix d'idioma
    if (!el.closest('a')) {
      var l2 = lang.slice(0, 2), a = document.createElement('a');
      a.href = (l2 === 'es' || l2 === 'en' ? l2 + '/' : '') + 'com-funciona.html#estat-dades';
      el.parentNode.insertBefore(a, el); a.appendChild(el);
    }
  }).catch(function () { el.parentNode && (el.textContent = '–'); }); });
})();

// Cita: posa la data d'avui i botó per copiar-la (Sobre el projecte)
(function () {
  var cita = document.getElementById('cita-text');
  if (!cita) { return; }
  var avui = cita.querySelector('.cita-avui');
  if (avui) { avui.textContent = new Date().toLocaleDateString('ca-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
  var boto = document.getElementById('cita-copia');
  if (!boto || !navigator.clipboard) { if (boto) { boto.hidden = true; } return; }
  var txt0 = boto.textContent;
  boto.addEventListener('click', function () {
    navigator.clipboard.writeText(cita.textContent.replace(/\s+/g, ' ').trim()).then(function () {
      boto.textContent = ({ es: 'Copiada ✓', en: 'Copied ✓' })[(document.documentElement.lang || 'ca').slice(0, 2)] || 'Copiada ✓';
      setTimeout(function () { boto.textContent = txt0; }, 2000);
    }, function () { (function (n) { try { var r = document.createRange(); r.selectNodeContents(n); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} })(cita); });   // si el navegador no deixa copiar, queda seleccionat
  });
})();

// Compartir: la pàgina (peu), cada gràfic (icona al costat del títol) i la fitxa d'una zona (window.comparteix).
// Al mòbil fa servir el menú de compartir del sistema; a l'ordinador, un menú petit amb WhatsApp, Telegram, X i copiar l'enllaç.
// Els gràfics es poden compartir o baixar com a imatge PNG amb el títol i l'adreça del web.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { comp: 'Comparteix', pag: 'Comparteix aquesta pàgina', graf: 'Comparteix aquest gràfic', copia: "Copia l'enllaç", copiat: 'Enllaç copiat', baixa: 'Baixa la imatge (PNG)', web: 'La neu en xifres', csv: 'Baixa les dades (CSV)', buida: 'Cel·la buida: aquell dia, sense cota', gran: 'Pantalla completa', sistema: 'Comparteix…', tancaGran: 'Tanca la pantalla completa', font: 'Font: La neu en xifres (laneuenxifres.cat), CC BY 4.0' },
    es: { comp: 'Comparte', pag: 'Comparte esta página', graf: 'Comparte este gráfico', copia: 'Copia el enlace', copiat: 'Enlace copiado', baixa: 'Descarga la imagen (PNG)', web: 'La nieve en cifras', csv: 'Descarga los datos (CSV)', buida: 'Celda vacía: ese día, sin cota', gran: 'Pantalla completa', sistema: 'Compartir…', tancaGran: 'Cierra la pantalla completa', font: 'Fuente: La nieve en cifras (laneuenxifres.cat), CC BY 4.0' },
    en: { comp: 'Share', pag: 'Share this page', graf: 'Share this chart', copia: 'Copy link', copiat: 'Link copied', baixa: 'Download image (PNG)', web: 'Snow in Numbers', csv: 'Download data (CSV)', buida: 'Empty cell: no snow line that day', gran: 'Full screen', sistema: 'Share…', tancaGran: 'Close full screen', font: 'Source: Snow in Numbers (laneuenxifres.cat), CC BY 4.0' }
  }[lang] || null;
  if (!T) { return; }
  var ICONA = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';
  var tactil = window.matchMedia('(pointer: coarse)').matches;
  var menu = null;

  function urlNeta(ancora) {
    var u = location.href.split('#')[0].split('?')[0];
    return ancora ? u + '#' + ancora : u;
  }
  function tanca() { if (menu) { menu.remove(); menu = null; document.removeEventListener('click', foraMenu, true); } }
  function foraMenu(e) { if (menu && !menu.contains(e.target)) { tanca(); } }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { tanca(); } });

  // Imatge del gràfic: fons del tema, títol a dalt (en les línies que calguin) i, a baix, el logo, el nom i l'adreça del web
  function imatge(canvas, titol, cb, extra) {
    var logo = new Image(), fet = false, pinta = function (l) { if (!fet) { fet = true; pintaImatge(canvas, titol, cb, extra, l); } };
    logo.onload = function () { pinta(logo); }; logo.onerror = function () { pinta(null); }; setTimeout(function () { pinta(null); }, 4000);
    logo.src = 'img/app/icona-192.png?v=2';
  }
  function pintaImatge(canvas, titol, cb, extra, logo) {
    var ctxt = contextDe(canvas);
    var esc = Math.max(1, canvas.width / (canvas.clientWidth || canvas.width)), w = canvas.width, h = canvas.height, m = 18 * esc;
    var c = document.createElement('canvas'), x = c.getContext('2d'), st = getComputedStyle(document.body), lletra = '500 ' + (12 * esc) + 'px Inter, system-ui, sans-serif';
    var linies = function (text) {
      var l = [];
      text.split(' ').forEach(function (p) {
        var n = l.length - 1, t = n < 0 ? p : l[n] + ' ' + p;
        if (n < 0 || x.measureText(t).width > w) { l.push(p); } else { l[n] = t; }
      });
      return l;
    };
    x.font = lletra;
    var peu = linies(extra || fontsDe(canvas)), lletraT = '700 ' + (17 * esc) + 'px Inter, system-ui, sans-serif';
    x.font = lletraT;
    var tit = linies(titol), alt = 22 * (tit.length - 1), cap = ((ctxt ? 64 : 44) + alt) * esc;
    c.width = w + 2 * m; c.height = h + cap + (40 + 18 * peu.length) * esc;
    x.fillStyle = st.backgroundColor && st.backgroundColor !== 'rgba(0, 0, 0, 0)' ? st.backgroundColor : '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = st.color || '#1f2937';
    x.font = lletraT;
    tit.forEach(function (t, n) { x.fillText(t, m, (30 + 22 * n) * esc); });
    x.drawImage(canvas, m, cap);
    x.font = lletra;
    x.globalAlpha = 0.7;
    if (ctxt) { x.fillText(ctxt, m, (50 + alt) * esc); }
    peu.forEach(function (t, n) { x.fillText(t, m, c.height - (21 + 18 * (peu.length - n)) * esc); });
    x.globalAlpha = 1;
    if (logo) { x.imageSmoothingQuality = 'high'; x.drawImage(logo, m, c.height - 30 * esc, 20 * esc, 20 * esc); }
    x.font = '600 ' + (12 * esc) + 'px Inter, system-ui, sans-serif';
    x.fillText(T.web + ' · laneuenxifres.cat', m + (logo ? 27 * esc : 0), c.height - 15.5 * esc);
    c.toBlob(cb, 'image/png');
  }
  // De quina zona i temporada (o dia) és el gràfic de la portada, tal com es llegeix als seus desplegables: fora del web el títol sol no ho diu
  function contextDe(canvas) {
    if (!canvas || !/^g-(sup|cota|comp|perfil)$/.test(canvas.id)) { return ''; }
    return ['sel-zona', canvas.id === 'g-perfil' ? 'sel-dia' : 'sel-temporada'].map(function (id) {
      var s = document.getElementById(id), o = s && s.options[s.selectedIndex];
      return o ? o.text.trim() : '';
    }).filter(Boolean).join(' · ');
  }
  // «Fonts: …», tal com surt a sota del gràfic
  function fontsDe(canvas) {
    var g = canvas.closest('.grafic'), p = g && g.querySelector('.g-fonts');
    return p ? p.textContent.replace(/\s+/g, ' ').trim() : '';
  }
  window.imatgeGrafic = imatge;   // el laboratori la fa servir per als seus botons de PNG
  function nomFitxer(titol) {
    return (titol || 'grafic').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) + '.png';
  }

  // Dades del gràfic (Chart.js) en CSV: una columna per sèrie visible, amb l'eix x de cada punt
  function dadesCsv(canvas) {
    var ch = window.Chart && Chart.getChart && Chart.getChart(canvas);
    if (!ch || !ch.data || !ch.data.datasets) { return null; }
    var labels = ch.data.labels || [], xs = [], files = {}, series = [], buides = false;
    var temps = ch.scales && ch.scales.x && /time/.test(ch.scales.x.type || '');
    // El dia, en hora local: els gràfics posen cada punt a la mitjanit d'aquí, i en UTC encara és el dia d'abans
    function clau(x) {
      if (!temps || typeof x !== 'number') { return String(x); }
      var d = new Date(x); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    ch.data.datasets.forEach(function (ds, i) {
      if (!ds || !ch.isDatasetVisible(i) || !Array.isArray(ds.data) || !ds.data.length) { return; }
      var nom = String(ds.label || ('sèrie ' + (i + 1))), col = series.length;
      if (typeof window.tradueix === 'function') { nom = window.tradueix(nom); }
      nom = nom.replace(/"/g, "'");
      series.push(nom);
      ds.data.forEach(function (v, j) {
        var x, y;
        if (v && typeof v === 'object' && !Array.isArray(v)) { x = v.x != null ? v.x : labels[j]; y = v.y; }
        else { x = labels[j]; y = v; }
        if (v && v.nota === 'Inici de temporada') { return; }   // el punt d'inici afegit al gràfic no és cap imatge
        if (v && v.sense) {   // sense cota: cel·la buida, no el sostre del gràfic
          buides = true;
          var kb = clau(x); if (!files[kb]) { files[kb] = {}; xs.push(kb); }
          return;
        }
        if (x == null || y == null || typeof y !== 'number' || !isFinite(y)) { return; }
        var k = clau(x);
        if (!files[k]) { files[k] = {}; xs.push(k); }
        files[k][col] = y;
      });
    });
    if (!series.length || !xs.length) { return null; }
    var tx = ch.options && ch.options.scales && ch.options.scales.x && ch.options.scales.x.title, nomX = tx && tx.display && tx.text ? String(tx.text) : (temps ? 'data' : 'x');
    if (typeof window.tradueix === 'function') { nomX = window.tradueix(nomX); }
    if (temps || xs.every(function (k) { return !isNaN(Number(k)); })) { xs.sort(function (a, b) { return isNaN(Number(a)) ? (a < b ? -1 : a > b ? 1 : 0) : Number(a) - Number(b); }); }
    var ctxt = contextDe(canvas);
    var l = (ctxt ? ['# ' + ctxt] : []).concat('# ' + T.font, '# ' + fontsDe(canvas), '# ' + location.href.split('#')[0], buides ? ['# ' + T.buida] : [], '"' + nomX.replace(/"/g, "'") + '",' + series.map(function (n) { return '"' + n + '"'; }).join(','));
    xs.forEach(function (k) { l.push('"' + k.replace(/"/g, "'") + '",' + series.map(function (n, c) { var v = files[k][c]; return v == null ? '' : String(Math.round(v * 1000) / 1000); }).join(',')); });
    return new Blob(['\ufeff' + l.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
  }
  function baixa(bl, nom) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = nom;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  // Pantalla completa d'un gràfic: el bloc .grafic ocupa tota la finestra (també a l'iPhone, que no deixa fer
  // pantalla completa d'un element); Chart.js es redimensiona sol. Esc, el botó × o el botó enrere el tanquen.
  var gran = null;
  function tancaGran() {
    if (!gran) { return; }
    var g = gran; gran = null;
    g.el.classList.remove('grafic-gran'); document.documentElement.classList.remove('amb-grafic-gran');
    if (g.x) { g.x.remove(); }
    if (g.boto) { try { g.boto.focus({ preventScroll: true }); } catch (e) {} }
    window.scrollTo(0, g.y);
    if (history.state && history.state.graficGran) { history.back(); }
  }
  function obreGran(g, boto) {
    if (gran) { tancaGran(); }
    gran = { el: g, boto: boto, y: window.scrollY };
    var x = document.createElement('button'); x.type = 'button'; x.className = 'gg-tanca'; x.textContent = '×';
    x.title = T.tancaGran; x.setAttribute('aria-label', T.tancaGran);
    x.addEventListener('click', tancaGran);
    g.appendChild(x); gran.x = x;
    g.classList.add('grafic-gran'); document.documentElement.classList.add('amb-grafic-gran');
    try { history.pushState({ graficGran: 1 }, ''); } catch (e) {}
    x.focus({ preventScroll: true });
  }
  window.addEventListener('popstate', function () { if (gran) { var g = gran; gran = null; g.el.classList.remove('grafic-gran'); document.documentElement.classList.remove('amb-grafic-gran'); if (g.x) { g.x.remove(); } window.scrollTo(0, g.y); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && gran) { tancaGran(); } });

  function comparteix(boto, o) {
    var text = o.titol ? o.titol + ' · ' + T.web : document.title;
    // Gràfics al mòbil: menú amb «Comparteix…» (menú del sistema), PNG, CSV i pantalla completa
    if (tactil && navigator.share && !o.canvas) {
      navigator.share({ title: text, text: text, url: o.url }).catch(function () {});
      return;
    }
    var sistema = function () {
      var basic = function () { navigator.share({ title: text, text: text, url: o.url }).catch(function () {}); };
      if (navigator.canShare && window.File) {
        imatge(o.canvas, o.titol, function (b) {
          var f = b && new File([b], nomFitxer(o.titol), { type: 'image/png' });
          if (f && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: text, text: text + '\n' + o.url }).catch(function () {}); } else { basic(); }
        });
      } else { basic(); }
    };
    if (menu) { var era = menu.boto === boto; tanca(); if (era) { return; } }
    menu = document.createElement('div');
    menu.className = 'menu-comparteix'; menu.boto = boto; menu.setAttribute('role', 'menu');
    var tu = encodeURIComponent(text), uu = encodeURIComponent(o.url);
    var opcions = tactil && navigator.share ? [] : [
      ['WhatsApp', 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + o.url)],
      ['Telegram', 'https://t.me/share/url?url=' + uu + '&text=' + tu],
      ['X', 'https://x.com/intent/post?url=' + uu + '&text=' + tu]
    ];
    var ambCsv = o.canvas && window.Chart && Chart.getChart && Chart.getChart(o.canvas);
    menu.innerHTML = (tactil && navigator.share ? '<button type="button" role="menuitem" data-acc="sistema">' + T.sistema + '</button>' : '') +
      opcions.map(function (p) { return '<a role="menuitem" target="_blank" rel="noopener" href="' + p[1] + '">' + p[0] + '</a>'; }).join('') +
      '<button type="button" role="menuitem" data-acc="copia">' + T.copia + '</button>' +
      (o.canvas ? '<button type="button" role="menuitem" data-acc="baixa">' + T.baixa + '</button>' : '') +
      (ambCsv ? '<button type="button" role="menuitem" data-acc="csv">' + T.csv + '</button>' : '') +
      (o.grafic ? '<button type="button" role="menuitem" data-acc="gran">' + T.gran + '</button>' : '');
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-acc]');
      if (!b) { if (e.target.closest('a')) { setTimeout(tanca, 0); } return; }
      var acc = b.getAttribute('data-acc');
      if (acc === 'sistema') { tanca(); sistema(); return; }
      if (acc === 'gran') { tanca(); obreGran(o.grafic, boto); return; }
      if (acc === 'csv') { var bl = dadesCsv(o.canvas); if (bl) { baixa(bl, nomFitxer(o.titol).replace(/\.png$/, '.csv')); } tanca(); return; }
      if (acc === 'copia') {
        var fet = function () { b.textContent = T.copiat + ' ✓'; setTimeout(tanca, 1100); };
        if (navigator.clipboard) { navigator.clipboard.writeText(o.url).then(fet, function () { prompt(T.copia, o.url); }); } else { prompt(T.copia, o.url); }
      } else {
        imatge(o.canvas, o.titol, function (bl) { baixa(bl, nomFitxer(o.titol)); tanca(); });
      }
    });
    document.body.appendChild(menu);
    var r = boto.getBoundingClientRect(), mw = menu.offsetWidth;
    // Sota el botó; si allà no hi cap (la barra de pestanyes de l'app també tapa), a sobre, i si tampoc, tan avall com es pugui
    var ba = document.querySelector('.barra-app'), baix = ba && ba.offsetHeight ? ba.getBoundingClientRect().top : window.innerHeight, mh = menu.offsetHeight;
    var dalt = r.bottom + 6;
    if (dalt + mh > baix - 6) { dalt = r.top - 6 - mh >= 8 ? r.top - 6 - mh : Math.max(8, baix - 6 - mh); }
    menu.style.top = (dalt + window.scrollY) + 'px';
    menu.style.left = Math.max(8, Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - mw - 8)) + 'px';
    setTimeout(function () { document.addEventListener('click', foraMenu, true); }, 0);
  }
  window.comparteix = function (boto, url, titol) { comparteix(boto, { url: url, titol: titol }); };

  function botoIcona(etiqueta) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'boto-comparteix'; b.innerHTML = ICONA;
    b.title = etiqueta; b.setAttribute('aria-label', etiqueta);
    return b;
  }
  // Gràfics
  document.querySelectorAll('.grafic .cap-grafic h3').forEach(function (h3) {
    var g = h3.closest('.grafic'), sec = h3.closest('section[id]');
    // Lectors de pantalla: cada gràfic sense descripció pròpia es presenta amb el seu títol
    var cv = g.querySelector('canvas');
    if (cv && !cv.hasAttribute('aria-label') && !cv.hasAttribute('aria-labelledby')) {
      if (!h3.id) { h3.id = 'tg-' + (cv.id || Math.random().toString(36).slice(2, 8)); }
      cv.setAttribute('role', 'img'); cv.setAttribute('aria-labelledby', h3.id);
    }
    if (g.hasAttribute('data-sense-comparteix')) { return; }   // el laboratori té els seus botons
    var b = botoIcona(T.graf);
    h3.parentNode.insertBefore(b, h3.nextSibling);   // fora del h3: alguns títols els reescriu el script
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var titol = (h3.textContent || '').trim();
      comparteix(b, { url: urlNeta(sec ? sec.id : ''), titol: titol, canvas: g.querySelector('canvas'), grafic: g });
    });
  });
  // Peu de pàgina
  var peu = document.querySelector('footer');
  if (peu) {
    var bp = document.createElement('button');
    bp.type = 'button'; bp.className = 'comparteix-peu'; bp.innerHTML = ICONA + ' ' + T.pag;
    bp.addEventListener('click', function (e) { e.stopPropagation(); comparteix(bp, { url: urlNeta(''), titol: '' }); });
    var d = document.createElement('div'); d.appendChild(bp);
    peu.insertBefore(d, peu.firstChild);
  }
})();

// Ajuda «?» als gràfics complexos: el text és a l'HTML (<div class="ajuda" hidden> just després del títol),
// així es tradueix amb la resta de la pàgina. Aquí només es crea el botó i la finestreta.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { boto: 'Com es llegeix aquest gràfic', tanca: 'Tanca' },
    es: { boto: 'Cómo se lee este gráfico', tanca: 'Cerrar' },
    en: { boto: 'How to read this chart', tanca: 'Close' }
  }[lang] || { boto: 'Ajuda', tanca: '×' };
  var obert = null;

  function tanca(tornaFocus) {
    if (!obert) { return; }
    var o = obert; obert = null;
    o.caixa.hidden = true;
    o.boto.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', fora, true);
    if (tornaFocus) { o.boto.focus(); }
  }
  function fora(e) { if (obert && !obert.caixa.contains(e.target) && !obert.boto.contains(e.target)) { tanca(false); } }
  function situa(o) {
    var c = o.caixa, r = o.boto.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    c.style.width = Math.min(340, vw - 16) + 'px';
    c.style.top = (r.bottom + window.scrollY + 8) + 'px';
    c.style.left = Math.max(8, Math.min(r.left + window.scrollX - 12, window.scrollX + vw - c.offsetWidth - 8)) + 'px';
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && obert) { tanca(true); } });
  window.addEventListener('resize', function () { if (obert) { situa(obert); } });
  // Si la pàgina canvia d'alçada amb la finestreta oberta (imatges o gràfics que acaben de carregar), la torna a enganxar al botó
  if ('ResizeObserver' in window) { new ResizeObserver(function () { if (obert) { situa(obert); } }).observe(document.body); }

  document.querySelectorAll('.ajuda[id]').forEach(function (caixa) {
    var h = caixa.previousElementSibling;
    while (h && !/^H[2-4]$/.test(h.tagName)) { h = h.previousElementSibling; }
    if (!h) { return; }
    var titol = (h.textContent || '').trim();
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'boto-ajuda'; b.title = T.boto;
    b.setAttribute('aria-label', T.boto + ': ' + titol);
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', caixa.id);
    // Fora del títol si el script el reescriu (té id) o si és a la capçalera d'un gràfic; si no, al final del títol
    if (h.id || h.parentNode.classList.contains('cap-grafic')) { h.parentNode.insertBefore(b, h.nextSibling); } else { h.appendChild(b); }
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'ajuda-tanca'; x.setAttribute('aria-label', T.tanca); x.textContent = '×';
    caixa.insertBefore(x, caixa.firstChild);
    caixa.setAttribute('role', 'dialog'); caixa.setAttribute('aria-label', T.boto + ': ' + titol); caixa.tabIndex = -1;
    document.body.appendChild(caixa);   // a nivell de pàgina: cap targeta la retalla
    var o = { boto: b, caixa: caixa };
    x.addEventListener('click', function () { tanca(true); });
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      var era = obert === o; tanca(false);
      if (era) { return; }
      // Al mòbil (app): l'ajuda puja en un full inferior, sencera i per sobre de la barra de pestanyes
      // (a sota del botó quedava fora de la pantalla si el «?» era a la part de baix)
      var fa = window.fullApp;
      if (fa && fa.actiu && fa.actiu()) {
        caixa.style.top = caixa.style.left = caixa.style.width = '';
        caixa.classList.add('ajuda-full'); caixa.hidden = false; b.setAttribute('aria-expanded', 'true');
        var vez = o.vez = (o.vez || 0) + 1;
        fa.obre(caixa, { titol: caixa.getAttribute('aria-label'), classe: 'fa-full-ajuda', enTancar: function () {
          if (o.vez !== vez) { return; }   // s'ha tornat a obrir abans que acabés de tancar-se
          caixa.hidden = true; caixa.classList.remove('ajuda-full'); document.body.appendChild(caixa); b.setAttribute('aria-expanded', 'false');
        } });
        return;
      }
      obert = o; caixa.hidden = false; b.setAttribute('aria-expanded', 'true');
      situa(o); caixa.focus({ preventScroll: true });
      setTimeout(function () { document.addEventListener('click', fora, true); }, 0);
    });
  });

  // Gràfics (canvas): per als lectors de pantalla, una imatge amb el títol del gràfic com a nom
  document.querySelectorAll('.grafic canvas').forEach(function (c) {
    if (c.hasAttribute('aria-label') || c.hasAttribute('aria-hidden')) { return; }
    var h = c.closest('.grafic').querySelector('h3, h4');
    if (h && (h.textContent || '').trim()) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', h.textContent.trim()); }
  });

  // Taules amples amb scroll propi: que també es puguin desplaçar amb el teclat (tabulador + fletxes)
  document.querySelectorAll('.taula-wrap').forEach(function (w) {
    if (!w.hasAttribute('tabindex')) { w.tabIndex = 0; }
    var t = w.querySelector('table');
    if (!w.hasAttribute('aria-label') && t) {
      var h = w.previousElementSibling;
      while (h && !/^H[2-4]$/.test(h.tagName)) { h = h.previousElementSibling; }
      var sec = w.closest('section, main:not(.cos-pagina)');
      if (!h && sec) { h = sec.querySelector('h2, h3'); }
      if (h) { w.setAttribute('role', 'region'); w.setAttribute('aria-label', (h.textContent || '').trim()); }
    }
  });

  // Taules de text llarg (.taula-fitxa): al mòbil cada fila es mostra com una fitxa; cada cel·la porta
  // el nom de la seva columna (ja traduït a la pàgina) per escriure'l a sobre amb CSS
  document.querySelectorAll('table.taula-fitxa').forEach(function (t) {
    var cap = [].map.call(t.querySelectorAll('thead th'), function (th) { return (th.textContent || '').trim(); });
    t.querySelectorAll('tbody tr').forEach(function (tr) {
      [].forEach.call(tr.children, function (td, i) { if (cap[i]) { td.setAttribute('data-et', cap[i]); } });
    });
  });

  // Capçalera dels gràfics: el títol i les icones «?» i compartir, junts en un sol bloc. Si el títol fa dues
  // línies, les icones queden al costat i no cauen soles a la línia de sota (el «Compara» va a la dreta)
  document.querySelectorAll('.cap-grafic > h3').forEach(function (h3) {
    var seg = h3.nextElementSibling;
    if (!seg || !/\bboto-(ajuda|comparteix)\b/.test(seg.className)) { return; }
    var t = document.createElement('div'); t.className = 'cap-titol';
    h3.parentNode.insertBefore(t, h3); t.appendChild(h3);
    while ((seg = t.nextElementSibling) && /\bboto-(ajuda|comparteix)\b/.test(seg.className)) { t.appendChild(seg); }
  });
})();

// Canvis de pàgina instantanis (com una app): el navegador es baixa per endavant les pàgines on és probable que
// vagis (només l'HTML; els estils i el codi ja són a la memòria cau): les pestanyes de la barra de l'app quan la pàgina
// ja ha carregat, i qualsevol altre enllaç de la web quan hi passes el ratolí per sobre. Amb «estalvi de dades»
// activat, no es fa. Navegadors sense suport: igual que abans.
(function () {
  var js = document.currentScript && document.currentScript.src;
  if (!js || !window.HTMLScriptElement || !HTMLScriptElement.supports || !HTMLScriptElement.supports('speculationrules')) { return; }
  if (navigator.connection && navigator.connection.saveData) { return; }
  var arrel = new URL('./', js).pathname;   // /nivomarti/ a la web publicada
  var pagina = { pathname: arrel + '*', search: '', hash: '*' };
  var noVol = { selector_matches: '[download], [target=_blank], [href$=".pdf"], [href$=".gpx"], [href$=".xml"], [href$=".zip"], [href*="/dades/"], [href*="/img/"]' };
  var regles = { prefetch: [
    // Enllaços de la web en general: en passar-hi per sobre o en començar a tocar-los
    { where: { and: [{ href_matches: pagina }, { not: noVol }] }, eagerness: 'moderate' }
  ], prerender: [
    // I en el moment de tocar-lo (abans d'aixecar el dit), la pàgina es comença a dibuixar d'amagat: en obrir-se ja
    // hi és. No les que tenen el 3D, el GPS o són per imprimir. Les visites només compten si la pàgina s'obre de debò.
    { where: { and: [{ href_matches: pagina }, { not: noVol },
      { not: { href_matches: [{ pathname: '*/neu3d.html' }, { pathname: '*/sortida.html' }, { pathname: '*/full-sortida.html' }, { pathname: '*/panell.html' }, { pathname: '*/widget.html' }] } }] },
      eagerness: 'conservative' }
  ] };
  var s = document.createElement('script'); s.type = 'speculationrules'; s.textContent = JSON.stringify(regles);
  document.head.appendChild(s);
  // Les pestanyes de la barra de l'app (i el menú de dalt a l'ordinador): poques pàgines, quan la pàgina ja és a punt
  function pestanyes() {
    var urls = [];
    document.querySelectorAll(document.documentElement.classList.contains('app-mobil') ? '.barra-app a[href]' : 'header .pagines > a.pag[href]').forEach(function (a) {
      if (a.getAttribute('aria-current') === 'page') { return; }
      var u; try { u = new URL(a.href, location.href); } catch (e) { return; }
      if (u.origin !== location.origin || u.pathname.indexOf(arrel) !== 0) { return; }
      u.hash = ''; if (urls.indexOf(u.href) < 0 && u.href !== location.href.split('#')[0]) { urls.push(u.href); }
    });
    if (!urls.length) { return; }
    var e = document.createElement('script'); e.type = 'speculationrules';
    e.textContent = JSON.stringify({ prefetch: [{ urls: urls.slice(0, 8), eagerness: 'immediate' }] });
    document.head.appendChild(e);
  }
  // No competeix amb els mapes: espera que les rajoles del mapa ja hi siguin (o 20 s) i, amb connexió lenta, no es fa
  var ef = navigator.connection && navigator.connection.effectiveType;
  if (ef && /2g|3g/.test(ef)) { return; }
  var ara = function () {
    var voltes = 0, quiet = 0;
    var iv = setInterval(function () {
      voltes++;
      var pendent = [].some.call(document.querySelectorAll('img.leaflet-tile, img.leaflet-image-layer'), function (im) { return !im.complete; });
      quiet = pendent ? 0 : quiet + 1;
      if ((voltes >= 3 && quiet >= 2) || voltes >= 20) { clearInterval(iv); (window.requestIdleCallback || setTimeout)(pestanyes, { timeout: 2500 }); }
    }, 1000);
  };
  var comenca = function () { if (window.desaMesTard) { window.desaMesTard.then(ara); } else { ara(); } };   // al mapa 3D, quan s'ha obert
  if (document.readyState === 'complete') { comenca(); } else { window.addEventListener('load', comenca); }
})();

// App instal·lable (PWA): service worker, botó «Instal·la l'app» al peu i, al mòbil, un avís discret
(function () {
  var js = document.currentScript && document.currentScript.src;
  if (!js || !('serviceWorker' in navigator)) { return; }
  var sw = new URL('sw.js', js);
  var installa = function () {
    // Primera visita: la pàgina s'ha carregat abans que el service worker existís, així que ni ella ni els seus
    // fitxers s'han desat. Quan en pren el control, li passem la llista perquè la pàgina també funcioni sense connexió.
    if (!navigator.serviceWorker.controller) {
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        var c = navigator.serviceWorker.controller;
        if (!c || !window.performance || !performance.getEntriesByType) { return; }
        var urls = [location.href].concat(performance.getEntriesByType('resource').map(function (r) { return r.name; }))
          .filter(function (u) { return u.indexOf(location.origin + '/') === 0; });
        c.postMessage({ tipus: 'desa-pagina', urls: urls.slice(0, 80) });
      });
    }
    navigator.serviceWorker.register(sw.href, { scope: new URL('./', sw).pathname }).catch(function () {});
  };
  // El mapa 3D l'ajorna fins que s'ha obert (desaMesTard, una promesa): baixar mig MB de pàgines per a sense connexió li prenia la cobertura
  window.addEventListener('load', function () { if (window.desaMesTard) { window.desaMesTard.then(installa); } else { installa(); } });

  var dins = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (dins) { return; }   // ja s'està fent servir com a app
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  // iOS 26: el botó Comparteix ja no és a la barra de Safari, és dins del menú «···». Safari 26 deixa la versió del sistema
  // congelada a «OS 18_6» a l'agent d'usuari, però «Version/26» sí que és real (altres navegadors d'iOS: «OS 26_x»).
  var versioIos = ios ? Math.max(+(/Version\/(\d+)/.exec(ua) || [0, 0])[1], +(/OS (\d+)_/.exec(ua) || [0, 0])[1]) : 0;
  var ios26 = versioIos >= 26;
  var mobil = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { titol: 'Instal·la l\'app', boto: 'Instal·la', tanca: 'Tanca', peu: 'Instal·la l\'app',
          text: 'Tingues La neu en xifres a la pantalla d\'inici, també sense connexió.',
          ios: 'Toca <b>Comparteix</b> <span aria-hidden="true">⬆︎</span> i després <b>Afegeix a la pantalla d\'inici</b>.',
          passosIos: ['Obre aquesta pàgina amb <b>Safari</b>.', 'Toca el botó <b>Comparteix</b> {C} a la barra de baix.',
                      'Tria <b>Afegeix a la pantalla d\'inici</b> i toca <b>Afegeix</b>.'],
          ios26: 'Toca <b>···</b>, després <b>Comparteix</b> <span aria-hidden="true">⬆︎</span> i <b>Afegeix a la pantalla d\'inici</b>.',
          passosIos26: ['Obre aquesta pàgina amb <b>Safari</b>.', 'Toca el botó <b>···</b> de la barra de baix i després <b>Comparteix</b> {C}.',
                        'Tria <b>Afegeix a la pantalla d\'inici</b> (si no hi és, toca <b>Més</b>) i toca <b>Afegeix</b>.'],
          passosAndroid: ['Toca el menú <b>⋮</b> de Chrome (a dalt a la dreta).', 'Tria <b>Instal·la l\'aplicació</b> o <b>Afegeix a la pantalla d\'inici</b>.'],
          passosPc: ['Al Chrome o l\'Edge, fes clic a la icona d\'instal·lar {I} de la barra d\'adreces.', 'O al menú <b>⋮</b>: <b>Desa i comparteix › Instal·la la pàgina com a aplicació</b>.'],
          fet: 'L\'app s\'obrirà sola, a pantalla completa, i les pàgines que hagis vist es podran consultar sense connexió.' },
    es: { titol: 'Instala la app', boto: 'Instalar', tanca: 'Cerrar', peu: 'Instala la app',
          text: 'Ten La nieve en cifras en la pantalla de inicio, también sin conexión.',
          ios: 'Toca <b>Compartir</b> <span aria-hidden="true">⬆︎</span> y luego <b>Añadir a pantalla de inicio</b>.',
          passosIos: ['Abre esta página con <b>Safari</b>.', 'Toca el botón <b>Compartir</b> {C} en la barra inferior.',
                      'Elige <b>Añadir a pantalla de inicio</b> y toca <b>Añadir</b>.'],
          ios26: 'Toca <b>···</b>, luego <b>Compartir</b> <span aria-hidden="true">⬆︎</span> y <b>Añadir a pantalla de inicio</b>.',
          passosIos26: ['Abre esta página con <b>Safari</b>.', 'Toca el botón <b>···</b> de la barra inferior y luego <b>Compartir</b> {C}.',
                        'Elige <b>Añadir a pantalla de inicio</b> (si no aparece, toca <b>Ver más</b>) y toca <b>Añadir</b>.'],
          passosAndroid: ['Toca el menú <b>⋮</b> de Chrome (arriba a la derecha).', 'Elige <b>Instalar aplicación</b> o <b>Añadir a pantalla de inicio</b>.'],
          passosPc: ['En Chrome o Edge, haz clic en el icono de instalar {I} de la barra de direcciones.', 'O en el menú <b>⋮</b>: <b>Guardar y compartir › Instalar página como aplicación</b>.'],
          fet: 'La app se abrirá a pantalla completa y las páginas que hayas visto se podrán consultar sin conexión.' },
    en: { titol: 'Install the app', boto: 'Install', tanca: 'Close', peu: 'Install the app',
          text: 'Keep Snow in Numbers on your home screen, offline too.',
          ios: 'Tap <b>Share</b> <span aria-hidden="true">⬆︎</span> then <b>Add to Home Screen</b>.',
          passosIos: ['Open this page in <b>Safari</b>.', 'Tap the <b>Share</b> button {C} in the bottom bar.',
                      'Choose <b>Add to Home Screen</b> and tap <b>Add</b>.'],
          ios26: 'Tap <b>···</b>, then <b>Share</b> <span aria-hidden="true">⬆︎</span> and <b>Add to Home Screen</b>.',
          passosIos26: ['Open this page in <b>Safari</b>.', 'Tap the <b>···</b> button in the bottom bar, then <b>Share</b> {C}.',
                        'Choose <b>Add to Home Screen</b> (if it is not there, tap <b>View More</b>) and tap <b>Add</b>.'],
          passosAndroid: ['Tap Chrome\'s <b>⋮</b> menu (top right).', 'Choose <b>Install app</b> or <b>Add to Home screen</b>.'],
          passosPc: ['In Chrome or Edge, click the install icon {I} in the address bar.', 'Or in the <b>⋮</b> menu: <b>Save and share › Install page as app</b>.'],
          fet: 'The app opens full screen, and pages you have visited stay available offline.' }
  }[lang];
  if (!T) { return; }
  var ICONA_COMPARTIR = '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-label="⬆︎"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var ICONA_INSTAL = '<svg class="ic" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7.5v6M9.5 11 12 13.5 14.5 11M8 20h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ICONA_MOBIL = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v7M9.5 11.5 12 14l2.5-2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var iconaApp = new URL('img/app/icona-192.png', sw).href;

  // iPhone: pantalla d'arrencada de l'app instal·lada. Sense «apple-touch-startup-image», iOS obre l'app amb una pantalla
  // blanca fins que la pàgina pinta. Es dibuixa aquí (fons blau nit de la capçalera, icona i nom) a la mida exacta
  // d'aquesta pantalla, i iOS la desa en afegir l'app a la pantalla d'inici. Només a iOS i amb la pàgina ja carregada.
  if (ios) {
    var pantallaInici = function () {
      var r = Math.min(window.devicePixelRatio || 1, 3), w = Math.min(screen.width, screen.height), h = Math.max(screen.width, screen.height);
      if (!w || !h) { return; }
      var nom = { ca: 'La neu en xifres', es: 'La nieve en cifras', en: 'Snow in Numbers' }[lang];
      var ic = new Image();
      ic.onload = function () {
        [['portrait', w, h], ['landscape', h, w]].forEach(function (o) {
          try {
            var c = document.createElement('canvas'); c.width = Math.round(o[1] * r); c.height = Math.round(o[2] * r);
            var x = c.getContext('2d'); if (!x) { return; }
            x.scale(r, r);
            var g = x.createLinearGradient(0, 0, 0, o[2]); g.addColorStop(0, '#12345f'); g.addColorStop(1, '#08162e');
            x.fillStyle = g; x.fillRect(0, 0, o[1], o[2]);
            var m = Math.round(Math.min(o[1], o[2]) * 0.3), cx = o[1] / 2, cy = o[2] / 2 - 24;
            x.drawImage(ic, cx - m / 2, cy - m / 2, m, m);
            x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'top';
            x.font = '600 22px -apple-system, system-ui, sans-serif';
            x.fillText(nom, cx, cy + m / 2 + 22);
            var l = document.createElement('link');
            l.rel = 'apple-touch-startup-image'; l.media = '(orientation: ' + o[0] + ')'; l.href = c.toDataURL('image/png');
            document.head.appendChild(l);
          } catch (e) {}
        });
      };
      ic.src = new URL('img/app/icona-512.png', sw).href;
    };
    var ara = function () { setTimeout(pantallaInici, 1500); };
    if (document.readyState === 'complete') { ara(); } else { window.addEventListener('load', ara); }
  }

  var st = document.createElement('style');
  st.textContent = '.avis-app{position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:2000;display:flex;gap:10px;align-items:center;' +
    'padding:10px 12px;border-radius:14px;background:var(--pagina,#fff);color:var(--text,#1d2330);border:1px solid var(--targeta-vora,#d4e2f1);' +
    'box-shadow:0 8px 28px rgba(8,22,46,.28);font-size:.88rem;line-height:1.35;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);animation:avis-app .35s ease-out}' +
    '.avis-app img{width:40px;height:40px;border-radius:10px;flex:none}.avis-app p{margin:0;flex:1}.avis-app strong{display:block;font-size:.95rem}' +
    '.avis-app .instal{flex:none;border:0;border-radius:999px;padding:8px 14px;font:inherit;font-weight:600;background:#12345f;color:#fff;cursor:pointer}' +
    '.avis-app .tanca,.guia-app .tanca{flex:none;border:0;background:none;color:var(--suau,#5b6475);font-size:1.4rem;line-height:1;padding:4px 6px;cursor:pointer}' +
    '@keyframes avis-app{from{transform:translateY(120%);opacity:0}}' +
    'footer .boto-app{display:inline-flex;align-items:center;gap:7px;margin:4px 0 10px;padding:7px 16px;border-radius:999px;border:1px solid rgba(143,193,255,.5);' +
    'background:rgba(143,193,255,.12);color:#fff;font:inherit;font-weight:600;line-height:1.3;cursor:pointer;transition:background .15s,border-color .15s}' +
    'footer .boto-app:hover,footer .boto-app:focus-visible{background:rgba(143,193,255,.24);border-color:#fff}' +
    '.guia-app-fons{position:fixed;inset:0;z-index:2001;background:rgba(8,22,46,.45);display:flex;align-items:flex-end;justify-content:center;padding:12px;animation:guia-fons .2s ease-out}' +
    '@media(min-width:700px){.guia-app-fons{align-items:center}}' +
    '.guia-app{position:relative;max-width:420px;width:100%;box-sizing:border-box;padding:18px 20px 16px;border-radius:18px;background:var(--targeta-b,#fff);color:var(--text,#1d2330);' +
    'border:1px solid var(--targeta-vora,#d4e2f1);box-shadow:0 14px 40px rgba(8,22,46,.35);font-size:.95rem;line-height:1.45;animation:avis-app .3s ease-out;margin-bottom:env(safe-area-inset-bottom)}' +
    '.guia-app .cap{display:flex;align-items:center;gap:12px;margin-bottom:10px}.guia-app .cap img{width:48px;height:48px;border-radius:12px}' +
    '.guia-app .tit{margin:0;font-size:1.1rem;flex:1}.guia-app ol{margin:0 0 10px;padding-left:1.3em}.guia-app li{margin:6px 0}' +
    '.guia-app .ic{vertical-align:-3px;color:var(--neu,#1f6feb)}.guia-app .nota{margin:0;font-size:.85rem;color:var(--suau,#5b6475)}' +
    '@keyframes guia-fons{from{opacity:0}}' +
    '@media (prefers-reduced-motion:reduce){.avis-app,.guia-app,.guia-app-fons{animation:none}}';
  document.head.appendChild(st);

  var peticio = null, caixa = null, boto = null;

  // Finestreta amb els passos (iPhone, o quan el navegador no ofereix el diàleg d'instal·lació)
  function guia() {
    var widget = {ca: 'La instal·lació des del navegador et dona accés a la web sense connexió. El giny de neu requereix l’aplicació nativa d’Android.',
      es: 'La instalación desde el navegador permite consultar la web sin conexión. El widget de nieve requiere la aplicación nativa de Android.',
      en: 'Installing from the browser lets you use the website offline. The snow widget requires the native Android app.'};
    var passos = ios ? (ios26 ? T.passosIos26 : T.passosIos) : (android ? T.passosAndroid : T.passosPc);
    var fons = document.createElement('div');
    fons.className = 'guia-app-fons';
    fons.innerHTML = '<div class="guia-app" role="dialog" aria-modal="true" aria-labelledby="guia-app-t">' +
      '<div class="cap"><img src="' + iconaApp + '" alt=""><strong class="tit" id="guia-app-t">' + T.titol + '</strong>' +
      '<button type="button" class="tanca" aria-label="' + T.tanca + '">×</button></div>' +
      '<ol>' + passos.map(function (p) { return '<li>' + p.replace('{C}', ICONA_COMPARTIR).replace('{I}', ICONA_INSTAL) + '</li>'; }).join('') + '</ol>' +
      '<p class="nota">' + T.fet + '</p>' + (android ? '<p class="nota">' + (widget[lang] || widget.ca) + '</p>' : '') + '</div>';
    var abans = document.activeElement, surt = null;
    function tanca(perEnrere) {
      if (!fons.parentNode) { return; }
      fons.remove(); document.removeEventListener('keydown', tecla); if (abans && abans.focus) { abans.focus(); }
      if (surt && perEnrere !== true) { surt(); } surt = null;
    }
    function tecla(e) { if (e.key === 'Escape') { tanca(); } }
    fons.addEventListener('click', function (e) { if (e.target === fons) { tanca(); } });
    fons.querySelector('.tanca').addEventListener('click', function () { tanca(); });
    document.addEventListener('keydown', tecla);
    document.body.appendChild(fons);
    // Botó «enrere» del mòbil: tanca la guia en lloc de sortir de la pàgina
    if (window.fullApp && window.fullApp.capa) { surt = window.fullApp.capa(function () { tanca(true); }); }
    fons.querySelector('.tanca').focus();
  }

  function instala() {
    if (!peticio) { guia(); return; }
    var p = peticio; peticio = null;
    amaga(false);
    p.prompt();
    p.userChoice.then(function (r) { if (r && r.outcome === 'dismissed') { amaga(true); } }).catch(function () {});
  }

  // Botó al peu de totes les pàgines
  var peu = document.querySelector('footer');
  if (peu) {
    boto = document.createElement('button');
    boto.type = 'button';
    boto.className = 'boto-app';
    boto.innerHTML = ICONA_MOBIL + '<span>' + T.peu + '</span>';
    boto.addEventListener('click', instala);
    var envol = document.createElement('div');
    envol.appendChild(boto);
    peu.insertBefore(envol, peu.firstChild);
  }

  function amaga(perSempre) {
    if (caixa) { caixa.remove(); caixa = null; }
    if (perSempre) { try { localStorage.setItem('app-avis', 'no'); } catch (e) {} }
  }

  // Avís flotant: només al mòbil, a partir de la segona visita, i fins que es tanca
  var visites = 0, avisOk = mobil;
  try {
    if (localStorage.getItem('app-avis') === 'no') { avisOk = false; }
    if (avisOk) {
      visites = (parseInt(localStorage.getItem('app-visites'), 10) || 0) + 1;
      localStorage.setItem('app-visites', String(visites));
    }
  } catch (e) { avisOk = false; }

  // No tapa la primera pantalla (cercadors, xifres): espera que la persona hagi fet scroll i no estigui escrivint
  function mostra() {
    if (!avisOk || caixa || (!peticio && !ios)) { return; }
    var actiu = document.activeElement;
    if (window.scrollY < window.innerHeight * 0.8 || (actiu && /^(INPUT|SELECT|TEXTAREA)$/.test(actiu.tagName))) {
      if (!mostra.espera) {
        mostra.espera = function () { if (window.scrollY >= window.innerHeight * 0.8) { window.removeEventListener('scroll', mostra.espera); mostra.espera = null; setTimeout(mostra, 1500); } };
        window.addEventListener('scroll', mostra.espera, { passive: true });
      }
      return;
    }
    caixa = document.createElement('div');
    caixa.className = 'avis-app';
    caixa.setAttribute('role', 'dialog');
    caixa.setAttribute('aria-label', T.titol);
    caixa.innerHTML = '<img src="' + iconaApp + '" alt="">' +
      '<p><strong>' + T.titol + '</strong>' + (peticio ? T.text : (ios26 ? T.ios26 : T.ios)) + '</p>' +
      (peticio ? '<button type="button" class="instal">' + T.boto + '</button>' : '') +
      '<button type="button" class="tanca" aria-label="' + T.tanca + '">×</button>';
    caixa.querySelector('.tanca').addEventListener('click', function () { amaga(true); });
    var b = caixa.querySelector('.instal');
    if (b) { b.addEventListener('click', instala); }
    document.body.appendChild(caixa);
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    peticio = e;
    if (visites >= 2) { setTimeout(mostra, 6000); }
  });
  window.addEventListener('appinstalled', function () {
    amaga(true);
    if (boto) { boto.parentNode.remove(); boto = null; }
  });
  // A l'iPhone no hi ha avís del navegador: s'explica com fer-ho, a partir de la segona visita
  if (ios && visites >= 2) { setTimeout(mostra, 8000); }
})();

// Enllaços «Compara» dels gràfics: obren el laboratori amb la zona que hi ha triada a la pàgina
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a.boto-lab[data-zona]');
  if (!a) { return; }
  var sel = document.getElementById(a.getAttribute('data-zona'));
  if (!sel || sel.selectedIndex < 0) { return; }
  var i = sel.selectedIndex, h = a.getAttribute('href');
  a.setAttribute('href', h.replace(/([=~])([a-z0-9_]+)\.\d+\./g, '$1$2.' + i + '.').replace(/([#&])z=\d+/, '$1z=' + i));
});

// Novetat: avís flotant del mapa de gruix de neu (es pot tancar i no torna a sortir; caduca sol)
(function () {
  var CLAU = 'novetat-gruix', FI = new Date(2027, 1, 1);
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { nou: 'Novetat', t: 'Gruix de neu, estimat', d: 'Quants centímetres hi ha a cada lloc. Entre estacions és una estimació', vull: 'Mira-ho', tanca: 'Tanca l\'avís' },
    es: { nou: 'Novedad', t: 'Espesor de nieve, estimado', d: 'Cuántos centímetros hay en cada lugar. Entre estaciones es una estimación', vull: 'Míralo', tanca: 'Cierra el aviso' },
    en: { nou: 'New', t: 'Snow depth, estimated', d: 'How many centimetres there are at each place. Between stations it is an estimate', vull: 'See it', tanca: 'Close notice' }
  }[lang];
  if (!T || new Date() > FI || document.getElementById('boto-gruix') || document.body.classList.contains('sense-novetat')) { return; }   // on hi ha el botó «Gruix de neu» (portada, Andorra) ja es veu
  try { if (localStorage.getItem(CLAU) === 'vist') { return; } } catch (e) { return; }
  if (window.matchMedia('(display-mode: standalone)').matches && !document.querySelector('footer')) { return; }
  // Qui arriba de fora (Instagram, Google, un enllaç) primer ha de veure les xifres: l'avís només surt navegant dins el web
  try { if (!document.referrer || new URL(document.referrer).origin !== location.origin) { return; } } catch (e) { return; }
  setTimeout(function () {
    if (document.querySelector('.avis-app, .guia-app')) { return; }   // no se superposa a l'avís d'instal·lar l'app
    var a = document.createElement('a');
    a.className = 'novetat';
    a.href = (lang === 'ca' ? './' : lang + '/') + '#gruix';
    a.innerHTML = '<span class="novetat-xip">' + T.nou + '</span><span class="novetat-text"><b>' + T.t + '</b><span>' + T.d + '</span></span>' +
      '<span class="novetat-vull">' + T.vull + ' →</span><button type="button" class="novetat-tanca" aria-label="' + T.tanca + '" title="' + T.tanca + '">×</button>';
    var marca = function () { try { localStorage.setItem(CLAU, 'vist'); } catch (e) {} };
    a.addEventListener('click', function (e) {
      if (e.target.closest('.novetat-tanca')) { e.preventDefault(); e.stopPropagation(); marca(); a.classList.add('fora'); setTimeout(function () { a.remove(); }, 300); return; }
      marca();
    });
    var aside = document.createElement('aside'); aside.className = 'novetat-aside'; aside.setAttribute('aria-label', T.nou);
    aside.appendChild(a); document.body.appendChild(aside);
    // Només surt una vegada i marxa sol: no ha de tapar el contingut mentre es llegeix
    marca();
    // Mai a sobre d'un mapa: si n'hi ha un a la part de baix de la pantalla, l'avís s'amaga fins que el mapa no hi és
    var MAPES = '.leaflet-container, .mapa-neu, .maplibregl-map, .mapa-int, .comparador, #resum-ara, .estat[data-xifres]';   // ni sobre les xifres del dia
    var tapaMapa = function () {
      var r = a.getBoundingClientRect(), dalt = Math.min(r.top || window.innerHeight - 100, window.innerHeight - 100);
      return [].some.call(document.querySelectorAll(MAPES), function (m) { var q = m.getBoundingClientRect(); return q.width && q.bottom > dalt && q.top < window.innerHeight; });
    };
    var revisa = function () { a.classList.toggle('amagada', tapaMapa()); };
    revisa();
    var fora = function () { if (!a.parentNode) { return; } a.classList.add('fora'); setTimeout(function () { a.remove(); }, 300); window.removeEventListener('scroll', desplaca); };
    var y0 = window.scrollY, rq = 0, desplaca = function () { if (!rq) { rq = requestAnimationFrame(function () { rq = 0; revisa(); }); } if (Math.abs(window.scrollY - y0) > 400) { fora(); } };   // un cop per fotograma: llegia mides a cada esdeveniment de scroll
    window.addEventListener('scroll', desplaca, { passive: true });
    setTimeout(fora, window.matchMedia('(max-width: 700px)').matches ? 8000 : 12000);
  }, 1800);
})();

// Canvi d'idioma: es queda al mateix lloc (fitxa, zona, mode del laboratori, vista 3D…): s'emporta ?… i #… de l'URL actual
(function () {
  function porta(a) {
    if (!a || !a.closest('.idiomes') || a.getAttribute('aria-current') === 'true') { return; }
    var base = a.href.split(/[?#]/)[0];
    a.href = base + location.search.replace(/([?&])captura=[^&]*&?/, '$1').replace(/[?&]$/, '') + location.hash;
  }
  ['click', 'auxclick', 'focusin', 'pointerdown'].forEach(function (ev) {
    document.addEventListener(ev, function (e) { porta(e.target && e.target.closest && e.target.closest('a')); }, true);
  });
})();

// Menú: desplegable «Mètode» (clic o teclat; es tanca en clicar fora o amb Esc)
(function () {
  var mobil = window.matchMedia('(max-width: 700px)');
  document.querySelectorAll('nav .grup').forEach(function (g) {
    var b = g.querySelector('.grup-boto'), menu = g.querySelector('.menu-grup');
    if (menu.querySelector('[aria-current="page"]')) { g.classList.add('actual'); }
    var movent = false;
    function dins(el) { return g.contains(el) || menu.contains(el); }
    function posa(obert) {
      // Mòbil: la fila de pàgines llisca i retallaria el menú; el portem a <body> com a panell fix just sota el botó
      if (movent) { return; }   // moure el menú amb el focus a dins dispara focusout (i tornaria a entrar aquí)
      movent = true;
      try {
        if (obert && mobil.matches) {
          menu.style.setProperty('--grup-top', Math.round(b.getBoundingClientRect().bottom) + 'px');
          menu.classList.add('flotant'); if (menu.parentNode !== document.body) { document.body.appendChild(menu); }
        } else if (menu.parentNode !== g) { menu.classList.remove('flotant'); g.appendChild(menu); }
      } finally { movent = false; }
      g.classList.toggle('obert', obert); b.setAttribute('aria-expanded', obert ? 'true' : 'false');
    }
    b.addEventListener('click', function (ev) { ev.stopPropagation(); posa(!g.classList.contains('obert')); if (g.classList.contains('obert') && mobil.matches) { var a = menu.querySelector('a'); if (a) a.focus({ preventScroll: true }); } });
    document.addEventListener('click', function (ev) { if (!dins(ev.target)) posa(false); });
    function esc(ev) { if (ev.key === 'Escape') { posa(false); b.focus(); } }
    g.addEventListener('keydown', esc); menu.addEventListener('keydown', esc);
    function surt(ev) { if (!dins(ev.relatedTarget)) posa(false); }
    g.addEventListener('focusout', surt); menu.addEventListener('focusout', surt);
    window.addEventListener('scroll', function () { if (menu.classList.contains('flotant')) posa(false); }, { passive: true });
    var fila = g.closest('.pagines'); if (fila) { fila.addEventListener('scroll', function () { if (menu.classList.contains('flotant')) posa(false); }, { passive: true }); }
    window.addEventListener('resize', function () { if (g.classList.contains('obert')) posa(false); });
  });
})();

// Si l'enllaç (#…) apunta a un bloc plegat, obre'l
(function () {
  function obre() {
    var id = location.hash.slice(1), el = id && document.getElementById(id);
    if (!el) { return; }
    // obre tots els plecs que el contenen; si és un títol seguit d'un plec, obre també aquell plec
    // «obre-ja»: aquests plecs s'obren de cop, sense l'animació d'alçada (dades.css), perquè el desplaçament trobi el destí
    var obert = false, d = el.closest('details');
    function ja(x) { x.classList.add('obre-ja'); setTimeout(function () { x.classList.remove('obre-ja'); }, 600); }
    while (d) { if (!d.open) { ja(d); d.open = true; obert = true; } d = d.parentElement && d.parentElement.closest('details'); }
    var seg = el.nextElementSibling;
    if (/^H[23]$/.test(el.tagName) && seg && seg.matches('details.plec') && !seg.open) { ja(seg); seg.open = true; obert = true; }
    if (obert) { el.scrollIntoView(); }
  }
  window.addEventListener('hashchange', obre); obre();
})();

// Pestanyes: <div class="grup-pest"> amb una .pest-barra de botons data-pest="id" i, a dins, els blocs amb aquests id.
// Només se'n veu un; un enllaç #id (o a qualsevol cosa de dins) obre la pestanya que toca. Recorda l'última triada.
(function () {
  document.querySelectorAll('.grup-pest').forEach(function (cont) {
    var botons = [].slice.call(cont.querySelectorAll('.pest-barra [data-pest]'));
    var panells = botons.map(function (b) { return document.getElementById(b.getAttribute('data-pest')); });
    var clau = 'pest-' + (cont.id || '');
    function activa(id, desa) {
      var trobat = false;
      botons.forEach(function (b, i) {
        var si = b.getAttribute('data-pest') === id; trobat = trobat || si;
        b.setAttribute('aria-selected', si ? 'true' : 'false'); b.tabIndex = si ? 0 : -1;
        if (panells[i]) { panells[i].classList.toggle('pest-amagada', !si); if (si) { panells[i].classList.add('visible'); } }
      });
      if (!trobat) { return false; }
      if (desa) {
        try { localStorage.setItem(clau, id); } catch (e) {}
        // El panell nou entra amb un fos suau (estil.css .pest-entra; res amb «reduir moviment»)
        var pn = document.getElementById(id); if (pn) { pn.classList.remove('pest-entra'); void pn.offsetWidth; pn.classList.add('pest-entra'); }
      }
      var arrencada = !desa && !inicialFet && marca && window.ResizeObserver;   // llavors la píndola la col·loca el ResizeObserver
      if (!arrencada) { centra(desa); }
      // Els mapes i gràfics del panell nou s'ajusten a la mida després que la pestanya ja es vegi (al mòbil lent, fer-ho
      // dins del toc el retardava: tots els gràfics i mapes de la pàgina escolten «resize»)
      if (desa) { requestAnimationFrame(function () { setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0); }); }
      else { window.dispatchEvent(new Event('resize')); }
      return true;
    }
    function centra(desa) {
      mouMarca();
      // Al mòbil la barra es desplaça de costat: que la pestanya triada quedi a la vista
      var bs = barraP && barraP.querySelector('[aria-selected="true"]');
      if (bs && barraP.scrollWidth > barraP.clientWidth + 2) {
        var l = bs.offsetLeft, r = l + bs.offsetWidth;
        if (l < barraP.scrollLeft || r > barraP.scrollLeft + barraP.clientWidth) { barraP.scrollTo({ left: Math.max(0, l - 24), behavior: desa ? 'smooth' : 'auto' }); }
      }
    }
    // Marca de la pestanya triada: una píndola que llisca d'un botó a l'altre
    var barraP = cont.querySelector('.pest-barra'), marca = null;
    if (barraP) { marca = document.createElement('span'); marca.className = 'pest-marca'; marca.setAttribute('aria-hidden', 'true'); barraP.insertBefore(marca, barraP.firstChild); barraP.classList.add('amb-marca'); }
    function mouMarca() {
      if (!marca) { return; }
      var b = barraP.querySelector('[aria-selected="true"]');
      if (!b || !b.offsetWidth) { marca.style.opacity = '0'; return; }
      var primer = !marca.style.width;
      if (primer) { marca.style.transition = 'none'; }
      marca.style.opacity = '1';
      marca.style.width = b.offsetWidth + 'px'; marca.style.height = b.offsetHeight + 'px';
      marca.style.transform = 'translate(' + b.offsetLeft + 'px,' + b.offsetTop + 'px)';
      if (primer) { void marca.offsetWidth; marca.style.transition = ''; }
    }
    window.addEventListener('resize', function (ev) { if (marca && ev.isTrusted) { marca.style.transition = 'none'; mouMarca(); void marca.offsetWidth; marca.style.transition = ''; } });
    // A l'arrencada la píndola es col·loca quan el navegador ja ha fet les mides (ResizeObserver), no mentre la pàgina
    // es carrega: llegir-les llavors obligava a calcular l'estil de tota la pàgina (~150 ms al mòbil lent)
    var inicialFet = false;
    if (marca && window.ResizeObserver) { new ResizeObserver(function () { if (!inicialFet || marca.style.opacity === '0') { inicialFet = true; centra(false); } }).observe(barraP); }
    function panellDe(el) { for (var i = 0; i < panells.length; i++) { if (panells[i] && panells[i].contains(el)) { return panells[i].id; } } return null; }
    function perHash(h) { var el = null; try { el = h && h.length > 1 && document.getElementById(decodeURIComponent(h.slice(1))); } catch (e) {} var p = el && panellDe(el); return p && activa(p, false) ? el : null; }
    botons.forEach(function (b, i) {
      b.setAttribute('aria-controls', b.getAttribute('data-pest'));
      b.addEventListener('click', function () {
        activa(b.getAttribute('data-pest'), true);
        var barra = cont.querySelector('.pest-barra'), r = barra.getBoundingClientRect();
        if (r.top < 0 || r.top > window.innerHeight * 0.5) { barra.scrollIntoView({ block: 'start' }); }
      });
      b.addEventListener('keydown', function (ev) {
        var d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (!d) { return; }
        var n = botons[(i + d + botons.length) % botons.length]; n.focus(); n.click();
      });
    });
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest && ev.target.closest('a[href*="#"]'); if (!a) { return; }
      var u = new URL(a.href, location.href);   // també «es/muntanya.html#simulador» (pàgines amb <base>)
      if (u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '') && u.search === location.search) { perHash(u.hash); }
    });
    window.addEventListener('hashchange', function () { var el = perHash(location.hash); if (el) { el.scrollIntoView(); } });
    var inicial = perHash(location.hash);
    if (!inicial) { var desat = null; try { desat = localStorage.getItem(clau); } catch (e) {} if (!desat || !activa(desat, false)) { activa(botons[0].getAttribute('data-pest'), false); } }
    else { setTimeout(function () { inicial.scrollIntoView(); }, 300); }
  });
})();

// Esquelets de càrrega: les xifres que encara diuen «–» brillen fins que arriba la dada (o fins a 12 s: llavors
// es queda el «–», que vol dir «sense dada»). Els «Carregant…» també brillen. No canvia cap text ni cap número.
(function () {
  var SEL = '.xifra .valor, .orients b, .gruix-cap .valor, .ra-x b';
  function marca(arrel) {
    [].forEach.call(arrel.querySelectorAll(SEL), function (el) {
      if (el.textContent.trim() === '–' && !el.children.length) { el.classList.add('esq'); }
    });
    [].forEach.call(arrel.querySelectorAll('p.carregant, td.carregant'), function (el) {
      if (/Carregant|Cargando|Loading/.test(el.textContent)) { el.classList.add('viu'); }
    });
  }
  function inici() {
    marca(document);
    if (!('MutationObserver' in window)) { return; }
    var mo = new MutationObserver(function (canvis) {
      canvis.forEach(function (c) {
        var el = c.target.nodeType === 3 ? c.target.parentNode : c.target;
        if (!el || !el.classList) { return; }
        if (el.classList.contains('esq') && el.textContent.trim() !== '–') { el.classList.remove('esq'); }
        if (el.classList.contains('viu') && !/Carregant|Cargando|Loading/.test(el.textContent)) { el.classList.remove('viu'); }
      });
    });
    [].forEach.call(document.querySelectorAll('.esq:not(.rotul):not(.pr-c-rot), .carregant.viu'), function (el) { mo.observe(el, { childList: true, characterData: true, subtree: true }); });
    // Els esquelets que són fora de la pantalla no brillen (la brillantor es repinta a cada fotograma al fil principal:
    // a la portada i a Clima eren uns 2 s de feina del mòbil durant els primers 12 s). En entrar a la pantalla brillen igual.
    var io = null;
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle('esq-quiet', !e.isIntersecting); }); });
      [].forEach.call(document.querySelectorAll('.esq:not(.rotul):not(.pr-c-rot), .carregant.viu, .grafics .lloc:not(.dibuixat)'), function (el) { io.observe(el); });
    }
    setTimeout(function () {
      if (io) { io.disconnect(); }   // .esq-quiet es queda: als 12 s l'esquelet ja s'ha fos i no ha de tornar a brillar d'amagat
      [].forEach.call(document.querySelectorAll('.esq:not(.rotul):not(.pr-c-rot)'), function (el) { el.classList.remove('esq'); });   // .rotul.esq = costat esquerre del comparador, no és un esquelet
      [].forEach.call(document.querySelectorAll('.carregant.viu'), function (el) { el.classList.remove('viu'); });
      mo.disconnect();
    }, 12000);
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Xifres que compten: dins dels blocs marcats amb data-xifres, cada número compta fins al seu valor la primera
// vegada que entra a la pantalla fent scroll. Les que ja es veuen en carregar la pàgina surten directament
// (no retarda la primera pintada). L'últim fotograma torna el text exacte: cap número inventat ni arrodonit.
// Les barres amb class «omple» s'omplen des de zero quan apareixen.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { return; }
  var lang = (document.documentElement.lang || 'ca').slice(0, 2), MIL = lang === 'en' ? ',' : '.', DEC = lang === 'en' ? '.' : ',';
  var SEL = '.rd-v, .xifra .valor, .orients b, .rr-v, .record b';
  var MES = /\d\s*(gen|febr?|març|mar|abr|apr|maig|may|juny?|jun|jul|ag|ago|aug|set|sep|oct|nov|des|dic|dec|ene|jan)\b\.?|\b(gen|febr?|abr|apr|maig|may|jun|jul|aug|sep|oct|nov|dec|jan)\.?\s*\d/i;
  var fets = typeof WeakSet === 'function' ? new WeakSet() : null, carregat = false;
  if (!fets) { return; }
  document.documentElement.classList.add('anima-barres');   // estil.css: les barres .omple comencen buides
  var RE = new RegExp('(\\d{1,3}(?:\\' + MIL + '\\d{3})+|\\d+)(\\' + DEC + '\\d+)?');
  function nodeNum(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { if (RE.test(n.nodeValue)) { return n; } }
    return null;
  }
  function format(v, grup, dec) {
    var s = v.toFixed(dec).split('.'), e = s[0];
    if (grup) { e = e.replace(/\B(?=(\d{3})+(?!\d))/g, MIL); }
    return e + (dec ? DEC + s[1] : '');
  }
  function anima(el) {
    var n = nodeNum(el); if (!n) { return; }
    var orig = n.nodeValue, m = orig.match(RE), ent = m[1], dec = m[2] ? m[2].length - 1 : 0;
    // Dates («7 des. 2026», «12 abr.», «Apr 12») i anys no compten
    if (/\b(19|20)\d{2}\b/.test(orig) && !/\d[.,]\d{3}/.test(orig)) { return; }
    if (MES.test(orig)) { return; }
    var fi = Number(ent.split(MIL).join('') + (m[2] ? '.' + m[2].slice(1) : '')); if (!isFinite(fi) || fi === 0) { return; }
    var grup = ent.indexOf(MIL) >= 0, ini = fi >= 1000 ? fi * 0.82 : 0, abans = orig.slice(0, m.index), despres = orig.slice(m.index + m[0].length), t0 = null, posat = orig;
    (function pas(t) {
      if (n.nodeValue !== posat) { return; }   // algú ha canviat el text mentrestant
      if (t0 === null) { t0 = t; }
      var k = Math.min((t - t0) / 900, 1), e = 1 - Math.pow(1 - k, 3);
      posat = n.nodeValue = k < 1 ? abans + format(ini + (fi - ini) * e, grup, dec) + despres : orig;
      if (k < 1) { requestAnimationFrame(pas); }
    })(performance.now());
  }
  var inicials = new WeakSet();
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      // Ja es veia quan va arribar la xifra (abans del primer scroll): sense animació
      if (inicials.has(e.target)) { inicials.delete(e.target); if (e.isIntersecting) { io.unobserve(e.target); return; } }
      if (!e.isIntersecting) { return; }
      io.unobserve(e.target);
      if (e.target.classList.contains('omple')) { e.target.classList.add('vista'); } else { anima(e.target); }
    });
  }, { threshold: 0.6 });
  function vigila(el) {
    if (fets.has(el) || !nodeNum(el) || el.closest('.esq-k') || el.classList.contains('esq')) { return; }
    // Una posició («8a de 8») tampoc: no és una quantitat i, pujant de 0 a 8, diria posicions falses
    if (/^\s*\d+(?:a|\.ª|st|nd|rd|th)[\s\u00a0]/.test(el.textContent)) { return; }
    // El grau de perill d'allaus no compta mai: mentre puja de 0 a 3 s'hi llegiria un grau fals
    if (el.querySelector('.rd-grau, .m-grau, .rt-grau')) { return; }
    fets.add(el);
    // Ja es veu en carregar: sense animació. Ho diu el primer avís de l'IntersectionObserver (mesurar-ho aquí forçava
    // un càlcul de tota la pàgina cada vegada que arribava una dada)
    if (!carregat) { inicials.add(el); }
    io.observe(el);
  }
  function inici() {
    var blocs = document.querySelectorAll('[data-xifres]');
    // Primer es llegeixen totes les posicions i després es marquen (llegir després de cada marca recalculava tota la pàgina)
    var om = [].slice.call(document.querySelectorAll('.omple')), hv = window.innerHeight;
    var ja = om.map(function (b) { var r = b.getBoundingClientRect(); return r.bottom > 0 && r.top < hv && r.width; });
    om.forEach(function (b, i) { if (ja[i]) { b.classList.add('vista'); } else { io.observe(b); } });
    if (!blocs.length) { return; }
    [].forEach.call(blocs, function (b) { [].forEach.call(b.querySelectorAll(SEL), vigila); });
    var mo = new MutationObserver(function (cs) {
      cs.forEach(function (c) {
        var el = c.target.nodeType === 3 ? c.target.parentNode : c.target;
        if (!el || !el.closest) { return; }
        var x = el.closest(SEL); if (x) { vigila(x); return; }
        if (el.querySelectorAll) { [].forEach.call(el.querySelectorAll(SEL), vigila); }
      });
    });
    [].forEach.call(blocs, function (b) { mo.observe(b, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] }); });
    // Després del primer scroll (o 4 s), tot el que aparegui ja pot comptar
    var marca = function () { carregat = true; };
    window.addEventListener('scroll', marca, { passive: true, once: true });
    setTimeout(marca, 4000);
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Barra «En aquesta pàgina» enganxada: quan la capçalera surt de la pantalla, una barra fina amb els mateixos
// enllaços queda a dalt i marca la secció on ets. No surt a les pàgines que ja tenen pestanyes enganxades.
// Al mòbil, si els enllaços no hi caben, un degradat indica que n'hi ha més.
(function () {
  var orig = document.querySelector('header nav .seccions');
  function desborda(el) {
    var f = function () { var d = el.scrollWidth > el.clientWidth + 4; el.classList.toggle('desborda', d && el.scrollLeft + el.clientWidth < el.scrollWidth - 4); };
    el.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f);
    // l'amplada canvia quan arriben les fonts o el mode app: torna a mirar-ho (si no, l'esvaïment de la dreta queda encallat).
    // El ResizeObserver també avisa de seguida en començar, ja amb la pàgina calculada (sense forçar-ne un càlcul)
    if (window.ResizeObserver) { new ResizeObserver(f).observe(el); } else { f(); }
    // (document.fonts.ready, només després de la primera pintada: llegir-lo a mitja càrrega obliga a calcular la pàgina)
    requestAnimationFrame(function () { setTimeout(function () { if (document.fonts && document.fonts.ready) { document.fonts.ready.then(f); } }, 0); });
    setTimeout(f, 1500);
  }
  if (!orig) { return; }
  desborda(orig);
  // A es/ i en/ els enllaços són «es/#estat» (per la <base>): compta el fragment si apunta a aquesta mateixa pàgina
  var mateixa = function (p) { return p.replace(/index\.html$/, ''); };
  var hashDe = function (a) { try { var u = new URL(a.href, location.href); return mateixa(u.pathname) === mateixa(location.pathname) && u.hash.length > 1 ? decodeURIComponent(u.hash) : ''; } catch (e) { return ''; } };
  var enllacos = [].filter.call(orig.querySelectorAll('a[href*="#"]'), function (a) { var h = hashDe(a); return !a.hidden && h && document.getElementById(h.slice(1)); });
  enllacos.forEach(function (a) { a.setAttribute('href', location.href.split('#')[0] + hashDe(a)); });   // salt dins la pàgina, sense recarregar
  if (enllacos.length < 2 || !('IntersectionObserver' in window)) { return; }
  // «salt-font»: la llista d'apartats, d'on la llegeix la capçalera plegada del mòbil. «salt-fix»: a més, barra enganxada a dalt a
  // l'ordinador (tret de les pàgines que ja hi tenen pestanyes)
  var barra = document.createElement('div');   // no <nav>: els estils de nav de la capçalera no s'hi han d'aplicar
  barra.className = document.querySelector('.pest-barra:not(.dins)') ? 'salt-font' : 'salt-font salt-fix'; barra.setAttribute('role', 'navigation'); barra.setAttribute('aria-label', (orig.querySelector('.et-seccions') || {}).textContent || '');
  var fila = document.createElement('div'); fila.className = 'fila';
  var copies = enllacos.map(function (a) {
    var c = a.cloneNode(true); c.removeAttribute('id'); c.tabIndex = -1; fila.appendChild(c);
    // Enllaços amb comportament propi (p. ex. els modes del Laboratori, data-mode): la còpia fa el mateix que l'original
    if (a.hasAttribute('data-mode')) { c.addEventListener('click', function (e) { e.preventDefault(); a.click(); }); }
    return c;
  });
  var amunt = document.createElement('button'); amunt.type = 'button'; amunt.className = 'salt-amunt'; amunt.textContent = '↑'; amunt.setAttribute('aria-hidden', 'true'); amunt.tabIndex = -1;
  amunt.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  barra.appendChild(fila); barra.appendChild(amunt);
  document.body.appendChild(barra);
  desborda(fila);
  var cap = document.querySelector('header');
  new IntersectionObserver(function (es) { var fora = !es[es.length - 1].isIntersecting; barra.classList.toggle('visible', fora); }).observe(cap);
  // Secció actual: la que ocupa la franja del mig de la pantalla
  var actual = null;
  function marca(id) {
    if (id === actual) { return; }
    actual = id;
    enllacos.concat(copies).forEach(function (a) { if (hashDe(a) === '#' + id) { a.setAttribute('aria-current', 'location'); } else { a.removeAttribute('aria-current'); } });
    // Les mides es llegeixen al fotograma següent, quan el navegador ja recalcula l'estil (no un cop més a part)
    requestAnimationFrame(function () {
      var c = fila.querySelector('[aria-current]');
      if (c && fila.scrollWidth > fila.clientWidth) { fila.scrollTo({ left: c.offsetLeft - 16, behavior: 'smooth' }); }
    });
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { marca(e.target.id); } });
  }, { rootMargin: '-40% 0px -55% 0px' });
  enllacos.forEach(function (a) { io.observe(document.getElementById(hashDe(a).slice(1))); });
})();

// Les altres pàgines amb la mateixa fluïdesa que la portada (cal <body data-destapa>):
//  · els gràfics de línies i barres es dibuixen d'esquerra a dreta la primera vegada que apareixen a la pantalla
//    (només retalla el dibuix: dades, eixos i escales són els de sempre; quan es redibuixen per canviar de zona, ja no);
//  · les barres horitzontals (.m-barra, .barra-r) i les columnes (.n3-col) creixen des de zero quan apareixen.
// Amb «reduir moviment» o sense IntersectionObserver no es fa res i tot surt com abans.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { return; }
  function inici() {
    if (!document.body || !document.body.hasAttribute('data-destapa')) { return; }
    // --- Gràfics
    if (typeof Chart !== 'undefined' && Chart.register) {
      var vistos = {}, NO = { pie: 1, doughnut: 1, polarArea: 1, radar: 1 };
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) { return; }
          io.unobserve(e.target); vistos[e.target.id] = true;
          var ch = Chart.getChart(e.target); if (ch) { obre(ch); }
        });
      }, { rootMargin: '0px 0px -12% 0px' });
      var obre = function (ch) {
        var a = ch.$vista, t0 = null; if (!a) { return; }
        (function pas(t) {
          if (ch.$vista !== a || !ch.ctx) { return; }
          if (t0 === null) { t0 = t; }
          var k = Math.min(1, (t - t0) / 1100); a.k = 1 - Math.pow(1 - k, 3);
          if (k >= 1) { ch.$vista = null; }
          ch.draw();
          if (k < 1) { requestAnimationFrame(pas); }
        })(performance.now());
      };
      Chart.register({
        id: 'destapaVista',
        afterInit: function (ch) {
          var c = ch.canvas;
          if (!c || !c.id || vistos[c.id] || NO[ch.config.type]) { return; }
          ch.$vista = { k: 0 };
          io.observe(c);
        },
        beforeDatasetsDraw: function (ch) {
          var a = ch.$vista, ca = ch.chartArea; if (!a || !ca) { return; }
          ch.ctx.save(); ch.ctx.beginPath(); ch.ctx.rect(0, 0, ca.left + (ca.right - ca.left) * a.k, ch.height); ch.ctx.clip();
        },
        afterDatasetsDraw: function (ch) { if (ch.$vista && ch.chartArea) { ch.ctx.restore(); } },
        beforeEvent: function (ch) { if (ch.$vista) { return false; } }   // sense tooltips de dades encara no dibuixades
      });
    }
    // --- Barres
    var SELB = '.m-barra, .barra-r, .n3-col';
    var ioB = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { ioB.unobserve(e.target); e.target.classList.remove('creix'); } });
    }, { threshold: 0.3 });
    // Només la primera vegada que cada bloc (l'element amb id més proper) mostra barres: quan es redibuixen
    // (canvi de zona, «Passa les setmanes», «Mostra'ls tots») surten directament.
    var blocsB = {};
    function barres(arrel) {
      var llista = arrel.matches && arrel.matches(SELB) ? [arrel] : arrel.querySelectorAll ? arrel.querySelectorAll(SELB) : [], nous = {};
      [].forEach.call(llista, function (b, i) {
        var bloc = b.parentNode && b.parentNode.closest ? b.parentNode.closest('[id]') : null, k = bloc ? bloc.id : '';
        if (b.$vista || (blocsB[k] && !nous[k])) { return; }
        blocsB[k] = nous[k] = true;
        b.$vista = true;
        b.style.setProperty('--retard', Math.min(i, 12) * 45 + 'ms');
        b.classList.add('creix');
        ioB.observe(b);
      });
    }
    barres(document.body);
    new MutationObserver(function (cs) {
      cs.forEach(function (c) { [].forEach.call(c.addedNodes, function (n) { if (n.nodeType === 1) { barres(n); } }); });
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Principi de temporada: els gràfics de la temporada s'apropen a les setmanes amb dades (fins 3 setmanes després
// de l'última dada, arrodonit al dia 1 o 15), com a la portada. Un botó «⤢ Tota la temporada» torna a l'eix sencer.
// zoomTemporada.max(ini, fi, ultima) torna el nou final de l'eix (ms) o null si no toca apropar-se.
window.zoomTemporada = (function () {
  var tota = false;
  function pot(ini, fi, ultima) { return ultima != null && isFinite(ultima) && ultima - ini < 100 * 864e5 && fi - ultima > 60 * 864e5; }
  return {
    pot: pot,
    max: function (ini, fi, ultima) {
      if (tota || !pot(ini, fi, ultima)) { return null; }
      var dz = new Date(ultima + 21 * 864e5);
      var m = (dz.getDate() <= 15 ? new Date(dz.getFullYear(), dz.getMonth(), 15) : new Date(dz.getFullYear(), dz.getMonth() + 1, 1)).getTime();
      return Math.min(m, fi);
    },
    // Botó: es mostra només si toca, i diu què passarà si el toques
    boto: function (b, potZoom, canvi) {
      if (!b) { return; }
      b.hidden = !potZoom; b.classList.remove('espera');   // «espera»: lloc reservat d'octubre a gener, perquè la pàgina no salti
      var text = function () {
        b.textContent = tota ? '⤡ Apropa a les dades' : '⤢ Tota la temporada';
        b.setAttribute('aria-pressed', tota ? 'true' : 'false');
      };
      text(); b.$canvi = canvi;
      // El botó canvia de seguida; els gràfics es tornen a pintar just després (al mòbil lent, abans es quedava aturat)
      if (!b.$zoom) { b.$zoom = true; b.addEventListener('click', function () { tota = !tota; text(); requestAnimationFrame(function () { setTimeout(b.$canvi, 0); }); }); }
    }
  };
})();

// Feina llarga feta a trossos: var passos = window.perPassos(); passos([f1, f2, f3]) fa cada pas en una tasca pròpia,
// després que el navegador hagi pintat la resposta al toc; entre pas i pas pot atendre un altre toc o el desplaçament.
// Una crida nova descarta els passos que quedaven de l'anterior (així no es barregen dues zones o dues temporades).
// passos.acaba() fa ara mateix els que falten (imprimir, ▶ Reprodueix…).
window.perPassos = (function () {
  var totes = [];
  window.addEventListener('beforeprint', function () { totes.forEach(function (p) { p.acaba(); }); });
  return function () {
    var cua = [], torn = 0;
    function seguent(meu) {
      if (meu !== torn || !cua.length) { return; }
      var f = cua.shift();
      try { f(); } finally { if (meu === torn && cua.length) { setTimeout(seguent, 0, meu); } }
    }
    var p = function (llista) {
      cua = llista.slice();
      var meu = ++torn;
      // Amb la pestanya amagada no hi ha fotogrames: no s'espera cap pintada
      if (document.hidden) { setTimeout(seguent, 0, meu); } else { requestAnimationFrame(function () { setTimeout(seguent, 0, meu); }); }
    };
    p.acaba = function () { torn++; while (cua.length) { cua.shift()(); } };
    totes.push(p);
    return p;
  };
})();

// Gràfics que es tornen a crear (canvi de zona, de temporada, de tema…): window.graficProper(canvas, crea) crea el
// gràfic nou quan el canvas és a la pantalla o a menys d'una pantalla, en el fotograma següent; els de més avall
// es creen quan t'hi acostes. Fins llavors s'hi veu el gràfic anterior (sense parpelleig). Als mòbils lents, tornar
// a crear tots els gràfics de la pàgina en cada toc la deixava aturada més d'un segon. En imprimir es creen tots.
// Si n'hi ha uns quants a la vegada, un per tasca (primer els que es veuen): junts aturaven la pàgina 0,3-0,4 s.
window.graficProper = (function () {
  var pend = new Map(), aPunt = [], posat = false;
  function treu(c) { aPunt = aPunt.filter(function (x) { return x !== c; }); }
  function fes(c) { var f = pend.get(c); pend.delete(c); if (f) { f(); } }
  function seguent() {
    posat = false;
    if (!aPunt.length) { return; }
    try { fes(aPunt.shift()); } finally { programa(); }
  }
  function programa() { if (!posat && aPunt.length) { posat = true; setTimeout(seguent, 0); } }
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    var veu = [], prop = [];
    es.forEach(function (e) {
      if (!e.isIntersecting) { return; }
      io.unobserve(e.target);
      if (!pend.has(e.target)) { return; }
      var r = e.boundingClientRect;
      (r.bottom > 0 && r.top < innerHeight ? veu : prop).push(e.target);
    });
    aPunt = veu.concat(aPunt, prop); programa();
  }, { rootMargin: '100% 0px' }) : null;
  window.addEventListener('beforeprint', function () { aPunt = []; Array.from(pend.keys()).forEach(function (c) { io.unobserve(c); fes(c); }); });
  var f = function (canvas, crea) {
    if (!io || !canvas) { crea(); return; }
    if (pend.has(canvas)) { io.unobserve(canvas); treu(canvas); }
    pend.set(canvas, crea); io.observe(canvas);
  };
  // Si el gràfic s'esborra abans que s'hagi creat, no s'ha de crear
  f.cancela = function (canvas) { if (canvas && pend.has(canvas)) { io.unobserve(canvas); treu(canvas); pend.delete(canvas); } };
  return f;
})();

// Impressió: els gràfics encara no vistos es dibuixen sencers i els plecs («Fonts i detalls»…) s'obren;
// en acabar, els plecs que s'han obert per imprimir es tornen a tancar.
(function () {
  var oberts = [], arrel = document.documentElement, tema = null;
  // El paper és blanc: amb el tema fosc, els títols clars i les caixes fosques no es llegien. «true»: abans de crear els gràfics
  window.addEventListener('beforeprint', function () { tema = arrel.getAttribute('data-tema') || ''; arrel.setAttribute('data-tema', 'clar'); }, true);
  window.addEventListener('afterprint', function () {
    if (tema === null) { return; }
    if (tema) { arrel.setAttribute('data-tema', tema); } else { arrel.removeAttribute('data-tema'); }
    tema = null;
  });
  window.addEventListener('beforeprint', function () {
    [].forEach.call(document.querySelectorAll('.revela'), function (e) { e.classList.add('visible'); });
    [].forEach.call(document.querySelectorAll('.creix'), function (e) { e.classList.remove('creix'); });
    [].forEach.call(document.querySelectorAll('.omple'), function (e) { e.classList.add('vista'); });
    if (window.Chart && Chart.instances) {
      Object.keys(Chart.instances).forEach(function (k) {
        var ch = Chart.instances[k]; if (!ch) { return; }
        ch.$vista = null; ch.stop(); ch.update('none');   // acabat de crear, el primer fotograma de l'animació és buit
      });
    }
    oberts = [].filter.call(document.querySelectorAll('details.plec:not([open])'), function (d) { d.open = true; return true; });
  });
  window.addEventListener('afterprint', function () { oberts.forEach(function (d) { d.open = false; }); oberts = []; });
})();

// Llistes de cims, estacions i rutes (.ll-altres): la barra fina de cada element creix des de zero quan la llista
// apareix a la pantalla, una darrere l'altra. Amb «reduir moviment» o sense IntersectionObserver, plenes de seguida.
(function () {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) { return; }
  function inici() {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) { return; }
        io.unobserve(e.target);
        var l = e.target;
        [].forEach.call(l.children, function (a, i) { a.style.setProperty('--ret', Math.min(i, 14) * 40 + 'ms'); });
        l.classList.add('ll-creix');
        requestAnimationFrame(function () { requestAnimationFrame(function () { l.classList.remove('ll-buida'); }); });
      });
    }, { threshold: 0.15 });
    [].forEach.call(document.querySelectorAll('.ll-altres'), function (l) {
      var r = l.getBoundingClientRect();
      if (r.top < innerHeight && r.bottom > 0) { return; }   // ja es veu en obrir la pàgina: tal com és
      l.classList.add('ll-buida'); io.observe(l);
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Icones de línia: els emojis de color del contingut (📍 ❄️ ⚠️ 🔔 📷 🥾…) es mostren com a icones de línia del
// mateix traç que la resta del web (blau del web, o el color del text dins botons i enllaços; ⚠ en ambre).
// Només canvia el dibuix: el text, els atributs i el que es comparteix o es llegeix en veu alta no canvien.
// No toca la capçalera, els desplegables (<option> no admet icones), els camps de text ni el mode presentació.
(function () {
  if (!document.createTreeWalker || !window.MutationObserver) { return; }
  var C = 'M17.5 15a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.3 1.8A3.6 3.6 0 0 0 6.5 15z';   // núvol
  var D = {
    pin: '<path d="M19 10c0 5.5-7 11.5-7 11.5S5 15.5 5 10a7 7 0 0 1 14 0z"/><circle cx="12" cy="10" r="2.6"/>',
    neu: '<path d="M2.5 12h19M12 2.5v19M19.5 15.5L16 12l3.5-3.5M4.5 8.5L8 12l-3.5 3.5M15.5 4.5L12 8 8.5 4.5M8.5 19.5L12 16l3.5 3.5"/>',
    munt: '<path d="M2.5 20.5L9 8.5l4 6.5 2.5-3.5 6 9z"/><path d="M7.4 11.5l1.6 1.7 1.6-1.2"/>',
    mobil: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.3h2"/>',
    esqui: '<circle cx="15.5" cy="4.5" r="1.7"/><path d="M3 16.5l17.5 5M7.5 11.5l3.5-3 3.5 1.5-2 4 3.5 3M11 8.5l-.5-2.5"/><path d="M14.5 10l3 1.5"/>',
    baixa: '<path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M4.5 19.5h15"/>',
    alerta: '<path d="M10.3 4.2L2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17.2v.01"/>',
    camera: '<path d="M14.5 4.5h-5l-2 2.5H4.5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h15a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.5"/>',
    campana: '<path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.8 8.5 2.8 8.5H3.2S6 15.5 6 9"/><path d="M10.2 20.8a2 2 0 0 0 3.6 0"/>',
    petjades: '<path d="M5 16v-2.4C5 11.5 4 10.5 4 8c0-2.7 1.5-5.5 4-5.5 1.8 0 2.5 1.8 2.5 3.5 0 3.1-2 5.7-2 8.7V16a1.75 1.75 0 0 1-3.5 0zM19 20v-2.4c0-2.1 1-3.1 1-5.6 0-2.7-1.5-5.5-4-5.5-1.8 0-2.5 1.8-2.5 3.5 0 3.1 2 5.7 2 8.7V20a1.75 1.75 0 0 0 3.5 0zM15.5 17H19M5 13h3.5"/>',
    gota: '<path d="M12 2.8S5.5 10 5.5 14.3a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
    diari: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 8.5h10M7 12h10M7 15.5h6"/>',
    bruixola: '<circle cx="12" cy="12" r="9"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
    impr: '<path d="M6.5 9V3.5h11V9M6.5 17.5H4.5a2 2 0 0 1-2-2v-4.5a2 2 0 0 1 2-2h15a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-2"/><path d="M6.5 14h11v6.5h-11z"/>',
    carpeta: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
    nevada: '<path d="' + C + '"/><path d="M8 18.5v.01M12 18.5v.01M16 18.5v.01M10 21.3v.01M14 21.3v.01"/>',
    pluja: '<path d="' + C + '"/><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
    tempesta: '<path d="' + C + '"/><path d="M12.5 13.5l-2.5 4h4l-2.5 4"/>',
    nuvol: '<path d="M17.5 19a4.5 4.5 0 0 0 0-9 6 6 0 0 0-11.3 1.8A3.6 3.6 0 0 0 6.5 19z"/>',
    solnuvol: '<path d="M9 2.5v1.5M3.6 4.6l1 1M15.4 4.6l-1 1M2 10h1.5M12.6 8.2A4 4 0 0 0 5.3 11.5"/><path d="M16.5 20.5h-9a4 4 0 1 1 1-7.9 5 5 0 0 1 9.4 1.8 3.1 3.1 0 0 1-1.4 6.1z"/>',
    boira: '<path d="M4 8h16M3 12h18M5 16h14M8 20h8"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    regla: '<path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
    llapis: '<path d="M16.5 3.5l4 4L8 20l-5 1 1-5z"/><path d="M14 6l4 4"/>',
    antena: '<circle cx="12" cy="12" r="1.6"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>',
    doc: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M8.5 13h7M8.5 16.5h5"/>',
    estrella: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    rellotge: '<path d="M6.5 2.5h11M6.5 21.5h11M7.5 2.5v3a4.5 4.5 0 0 0 9 0v-3M7.5 21.5v-3a4.5 4.5 0 0 1 9 0v3"/>',
    imatge: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.8"/><path d="M21 15.5l-5-5-9.5 9.5"/>',
    altaveu: '<path d="M11 5L6.5 9H3.5v6h3L11 19z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    baixada: '<path d="M2.5 7l7 7 4-4 8 8"/><path d="M15.5 18h6v-6"/>',
    pujada: '<path d="M2.5 17l7-7 4 4 8-8"/><path d="M15.5 6h6v6"/>',
    barres: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    avet: '<path d="M12 2.5l-5.5 7.5h3L5.5 16h13l-4-6h3z"/><path d="M12 16v5.5"/>',
    brot: '<path d="M7 20.5h10M12 20.5V12"/><path d="M12 12C12 8.5 9.8 6.5 5.5 6.5c0 3.6 2.2 5.5 6.5 5.5zM12 10.5c0-3.6 2.2-6 6.5-6 0 3.6-2.2 6-6.5 6z"/>',
    calendari: '<rect x="3.5" y="4.5" width="17" height="16" rx="2"/><path d="M3.5 9.5h17M8 2.5v4M16 2.5v4"/>',
    termo: '<path d="M14 14.8V4.5a2 2 0 0 0-4 0v10.3a4 4 0 1 0 4 0z"/><path d="M12 11v6"/>',
    copa: '<path d="M8 21h8M12 16.5V21M7 3.5h10v5a5 5 0 0 1-10 0z"/><path d="M7 5.5H4.5a3 3 0 0 0 3 4.5M17 5.5h2.5a3 3 0 0 1-3 4.5"/>',
    estrellab: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    estrellap: '<path fill="#000" d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    refugi: '<path d="M2.5 12 12 4l9.5 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-5.5h4V20"/>',
    play: '<path fill="#000" d="M8 4.9v14.2a.9.9 0 0 0 1.4.8l10.6-7.1a.9.9 0 0 0 0-1.6L9.4 4.1A.9.9 0 0 0 8 4.9z"/>',
    pausa: '<rect fill="#000" x="6.5" y="4.5" width="3.6" height="15" rx="1.1"/><rect fill="#000" x="13.9" y="4.5" width="3.6" height="15" rx="1.1"/>',
    amplia: '<path d="M14.5 3.5h6v6M9.5 20.5h-6v-6M20.5 3.5 14 10M3.5 20.5 10 14"/>',
    pantalla: '<path d="M3.5 8.5v-5h5M15.5 3.5h5v5M20.5 15.5v5h-5M8.5 20.5h-5v-5"/>',
    or: '<circle cx="12" cy="15" r="6"/><path d="M8.6 10 6.2 2.8h3.6L12 7.6l2.2-4.8h3.6L15.4 10"/><path d="M11.2 13.1l1.3-.8v5.4"/>',
    plata: '<circle cx="12" cy="15" r="6"/><path d="M8.6 10 6.2 2.8h3.6L12 7.6l2.2-4.8h3.6L15.4 10"/><path d="M10.2 13.4a1.9 1.9 0 1 1 3.3 1.3l-3.3 3h3.7"/>',
    bronze: '<circle cx="12" cy="15" r="6"/><path d="M8.6 10 6.2 2.8h3.6L12 7.6l2.2-4.8h3.6L15.4 10"/><path d="M10.3 12.4h3.4l-1.8 2a1.8 1.8 0 1 1-1.7 2.6"/>'
  };
  // emoji (sense el selector de variant) -> icona
  var M = { '📍': 'pin', '❄': 'neu', '⛰': 'munt', '🏔': 'munt', '📱': 'mobil', '⛷': 'esqui', '📥': 'baixa', '⚠': 'alerta',
    '📷': 'camera', '📸': 'camera', '🔔': 'campana', '🥾': 'petjades', '💧': 'gota', '📰': 'diari', '🧭': 'bruixola',
    '🖨': 'impr', '📂': 'carpeta', '🌨': 'nevada', '🌧': 'pluja', '⛈': 'tempesta', '☁': 'nuvol', '⛅': 'solnuvol',
    '🌫': 'boira', '☀': 'sol', '🏜': 'sol', '📏': 'regla', '✏': 'llapis', '📡': 'antena', '📄': 'doc', '⭐': 'estrella',
    '⏳': 'rellotge', '🖼': 'imatge', '🔊': 'altaveu', '📉': 'baixada', '📈': 'pujada', '📊': 'barres', '🎄': 'avet',
    '🌱': 'brot', '🗓': 'calendari', '🌡': 'termo', '🏆': 'copa', '🎚': 'barres',
    // Glifs de text que cada sistema dibuixa diferent (o en emoji de color): ☆★ racó, ⌂ refugi, ⏸ ❚❚ ▶ reprodueix,
    // ⤢ tota la temporada, ⛶ pantalla completa, ⬇ baixa, 🥇🥈🥉 podi. ▶ només dins botons (◀ ▶ de l'«Abans i ara» són fletxes).
    '☆': 'estrellab', '★': 'estrellap', '⌂': 'refugi', '⏸': 'pausa', '❚❚': 'pausa', '▶': 'play', '⤢': 'amplia',
    '⛶': 'pantalla', '⬇': 'baixa', '🥇': 'or', '🥈': 'plata', '🥉': 'bronze' };
  var NOMES_BOTO = { '▶': 1 };
  var url = {}, claus = Object.keys(M);
  var RE = new RegExp('(' + claus.join('|') + ')\\uFE0F?\\u200D?', 'g');
  var NO = 'header, option, select, textarea, input, script, style, title, svg, canvas, [contenteditable], .no-ico, .ico';
  function icona(e) {
    var n = M[e];
    if (!url[n]) {
      url[n] = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + D[n] + '</svg>') + '")';
    }
    var s = document.createElement('span');
    s.className = 'ico ico-' + n; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--ic', url[n]);
    return s;
  }
  function fes(node) {
    var t = node.nodeValue; RE.lastIndex = 0;
    if (!RE.test(t)) { return; }
    var p = node.parentNode; if (!p || !p.closest || p.closest(NO)) { return; }
    var boto = p.closest('button, .boto-play, [role="button"]');
    var frag = document.createDocumentFragment(), i = 0, m, fet = false; RE.lastIndex = 0;
    while ((m = RE.exec(t))) {
      if (NOMES_BOTO[m[1]] && !boto) { continue; }
      if (m.index > i) { frag.appendChild(document.createTextNode(t.slice(i, m.index))); }
      frag.appendChild(icona(m[1])); i = m.index + m[0].length; fet = true;
    }
    if (!fet) { return; }
    if (i < t.length) { frag.appendChild(document.createTextNode(t.slice(i))); }
    p.replaceChild(frag, node);
  }
  function recorre(arrel) {
    if (arrel.nodeType === 3) { fes(arrel); return; }
    if (arrel.nodeType !== 1 || (arrel.closest && arrel.closest(NO))) { return; }
    var w = document.createTreeWalker(arrel, NodeFilter.SHOW_TEXT, null), llista = [], n;
    while ((n = w.nextNode())) { llista.push(n); }
    llista.forEach(fes);
  }
  var cua = [], prog = false;
  function buida() { prog = false; var c = cua; cua = []; c.forEach(function (n) { if (n.isConnected) { recorre(n); } }); }
  function inici() {
    recorre(document.body);
    new MutationObserver(function (cs) {
      cs.forEach(function (c) {
        if (c.type === 'characterData') { cua.push(c.target); } else { [].forEach.call(c.addedNodes, function (n) { cua.push(n); }); }
      });
      if (cua.length && !prog) { prog = true; requestAnimationFrame(buida); }
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Avís d'error de càrrega amb un botó «Torna-ho a provar» (torna a carregar la pàgina). Mateix aspecte a tot el web (.estat-error).
window.avisError = function (cont, text) {
  if (!cont) { return null; }
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var d = document.createElement('div'); d.className = 'estat-error'; d.setAttribute('role', 'status');
  var p = document.createElement('p'); p.textContent = text;
  var b = document.createElement('button'); b.type = 'button'; b.className = 'rd-boto';
  b.textContent = lang === 'es' ? 'Vuelve a probar' : lang === 'en' ? 'Try again' : 'Torna-ho a provar';
  b.addEventListener('click', function () { location.reload(); });
  d.appendChild(p); d.appendChild(b); cont.appendChild(d);
  return d;
};

// Cercador ràpid (cerca.js): lupa al costat del selector d'idioma, tecla «/» i Ctrl/⌘ K. cerca.js és petit i es baixa
// quan el navegador està lliure (o en acostar-se a la lupa); l'índex (dades/cerca.json), en obrir-lo o en acostar-s'hi.
// window.obreCerca(text) l'obre des de qualsevol lloc (la barra plegada i el full «Més» del mòbil també).
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var TXT = { ca: 'Cerca cims, estacions, refugis, rutes i pàgines (tecla /)', es: 'Busca cimas, estaciones, refugios, rutas y páginas (tecla /)',
    en: 'Search peaks, ski resorts, huts, routes and pages (key /)' }[lang] || 'Cerca';
  var src = document.currentScript && document.currentScript.src;
  var url = src ? new URL('cerca.js?v=13', src).href : 'cerca.js?v=13';
  var carrega = null;
  function script() {
    if (window.Cerca) { return Promise.resolve(); }
    if (!carrega) {
      carrega = new Promise(function (ok, ko) {
        var s = document.createElement('script'); s.src = url; s.async = true;
        s.onload = ok; s.onerror = function () { carrega = null; s.remove(); ko(); };
        document.head.appendChild(s);
      });
    }
    return carrega;
  }
  function preCarrega() { script().then(function () { window.Cerca.carrega().catch(function () {}); }).catch(function () {}); }
  window.obreCerca = function (q) {
    if (window.Cerca) { window.Cerca.obre(q); return; }
    // L'iPhone només obre el teclat si un camp rep el focus dins del mateix toc: mentre arriba cerca.js, el té un camp
    // provisional invisible (cerca.js el treu i passa el focus al seu)
    if (!document.getElementById('cr-prov')) {
      var p = document.createElement('input'); p.id = 'cr-prov'; p.type = 'search'; p.setAttribute('aria-hidden', 'true'); p.tabIndex = -1;
      p.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0';
      document.body.appendChild(p); p.focus({ preventScroll: true });
    }
    script().then(function () { window.Cerca.obre(q); }).catch(function () { var p = document.getElementById('cr-prov'); if (p) { p.remove(); } });
  };
  window.botoCerca = function (classe) {
    var b = document.createElement('button'); b.type = 'button'; b.className = classe;
    b.title = TXT; b.setAttribute('aria-label', TXT); b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.2"/><path d="m15.3 15.3 4.7 4.7"/></svg>';
    b.addEventListener('click', function (e) { e.stopPropagation(); window.obreCerca(); });
    b.addEventListener('pointerenter', preCarrega, { once: true });
    b.addEventListener('touchstart', preCarrega, { once: true, passive: true });
    return b;
  };
  var idi = document.querySelector('header .idiomes');
  if (idi) { idi.insertBefore(window.botoCerca('boto-cerca'), idi.querySelector('.boto-tema')); }
  document.addEventListener('keydown', function (e) {
    var t = e.target, escrivint = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    var barra = e.key === '/' && !escrivint && !e.ctrlKey && !e.metaKey && !e.altKey;
    var k = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K');
    if ((barra || k) && !document.documentElement.classList.contains('pr-obert')) { e.preventDefault(); window.obreCerca(); }
  });
  // Quan el navegador està lliure, ja es baixa cerca.js (uns 10 kB comprimit): la primera obertura és immediata
  var lliure = window.requestIdleCallback || function (f) { return setTimeout(f, 2500); };
  var aviat = function () { lliure(function () { script().catch(function () {}); }, { timeout: 6000 }); };
  if (document.readyState === 'complete') { aviat(); } else { window.addEventListener('load', aviat); }
})();

// ===== App al mòbil (≤ 700 px, i també l'app instal·lada) =====
// Al mòbil el web es comporta com una app: barra de pestanyes a baix (Avui · Mapa 3D · Muntanya · Dades · Més),
// capçalera que s'encongeix en una barra fina amb la silueta real del Pirineu quan fas scroll, i un full que puja
// des de baix amb la resta de pàgines, l'idioma i el mode fosc. A l'ordinador no canvia res.
// window.fullApp.obre(contingut, {titol}) obre qualsevol contingut en un full inferior que es tanca lliscant avall.
(function () {
  // També el mòbil girat (horitzontal) i l'app instal·lada en horitzontal: pantalla tàctil baixa
  var mq = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  // Mòbil modest (≤ 2 GB de memòria o ≤ 4 nuclis): barres fixes sense difuminat (estil.css, html.gpu-justa)
  if ((navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)) { document.documentElement.classList.add('gpu-justa'); }
  var nav = document.querySelector('header nav .pagines');
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var T = {
    ca: { avui: 'Avui', mapa: 'Mapa 3D', munt: 'Muntanya', dades: 'Dades', mes: 'Més', full: 'Totes les pàgines', gDades: 'Dades i gràfics', gMetode: 'Mètode',
      gMes: 'Més', postals: 'Postals del dia', premsa: 'Premsa', idioma: 'Idioma', tema: 'Mode fosc', so: 'So suau quan canvia una xifra', app: 'Instal·la l\'app', tanca: 'Tanca', dalt: 'Inici de la pàgina', pestanyes: 'Seccions de l\'app', amunt: 'Torna a dalt', cerca: 'Cerca un cim, una estació, un refugi…' },
    es: { avui: 'Hoy', mapa: 'Mapa 3D', munt: 'Montaña', dades: 'Datos', mes: 'Más', full: 'Todas las páginas', gDades: 'Datos y gráficos', gMetode: 'Método',
      gMes: 'Más', postals: 'Postales del día', premsa: 'Prensa', idioma: 'Idioma', tema: 'Modo oscuro', so: 'Sonido suave cuando cambia una cifra', app: 'Instala la app', tanca: 'Cerrar', dalt: 'Inicio de la página', pestanyes: 'Secciones de la app', amunt: 'Volver arriba', cerca: 'Busca una cima, una estación, un refugio…' },
    en: { avui: 'Today', mapa: '3D map', munt: 'Mountain', dades: 'Data', mes: 'More', full: 'All pages', gDades: 'Data and charts', gMetode: 'Method',
      gMes: 'More', postals: 'Pictures of the day', premsa: 'Press', idioma: 'Language', tema: 'Dark mode', so: 'Soft sound when a figure changes', app: 'Install the app', tanca: 'Close', dalt: 'Top of the page', pestanyes: 'App sections', amunt: 'Back to top', cerca: 'Search for a peak, ski resort, hut…' }
  }[lang] || null;
  if (!T) { return; }
  var SVG = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var IC = {
    avui: '<path d="M2.5 19.5 9 9.5l3.6 5.2 2.2-3 6.7 7.8z"/><path d="m7.3 12.1 1.7.9 1.6-1.2"/><circle cx="17.5" cy="5.5" r="2.2"/>',
    mapa: '<path d="M12 3 3 7.5l9 4.5 9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
    munt: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.2 5-5 2.2 2.2-5z"/>',
    dades: '<path d="M3.5 20.5h17"/><path d="M6 17v-5"/><path d="M10.5 17V7"/><path d="M15 17v-8"/><path d="M19.5 17V4"/>',
    mes: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
    clima: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 11v6"/>',
    hidrologia: '<path d="M12 3.5s6 6.6 6 10.8a6 6 0 0 1-12 0C6 10.1 12 3.5 12 3.5z"/><path d="M9.2 14.6a2.9 2.9 0 0 0 2.6 2.7"/>',
    laboratori: '<path d="M9.5 3.5h5"/><path d="M10.5 3.5v6L5 19a1.3 1.3 0 0 0 1.1 2h11.8A1.3 1.3 0 0 0 19 19l-5.5-9.5v-6"/><path d="M7.5 15h9"/>',
    cronica: '<path d="M5 4.5h11.5v15H6.5A1.5 1.5 0 0 1 5 18z"/><path d="M16.5 8.5H19v9.5a1.5 1.5 0 0 1-2.5 1.1"/><path d="M8 8h5.5M8 11.5h5.5M8 15h3.5"/>',
    postals: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="m3.5 16 5-5 4 4 2.5-2.5 5.5 5"/><circle cx="15.5" cy="9" r="1.4"/>',
    premsa: '<path d="M4 10v4a1 1 0 0 0 1 1h2l6 4V5L7 9H5a1 1 0 0 0-1 1z"/><path d="M16.5 9a4 4 0 0 1 0 6"/><path d="M19 6.5a7.5 7.5 0 0 1 0 11"/>',
    funciona: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
    validacio: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.8 2.7L16.2 9.5"/>',
    sobre: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    lluna: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    so: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    app: '<rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>'
  };
  window.fullApp = null;
  if (!nav) { return; }
  // Prefix de l'idioma (./, es/, en/) i enllaços del menú que ja hi ha (textos ja traduïts)
  var inici = nav.querySelector('a.pag'), pre = inici ? (inici.getAttribute('href') || './').replace(/^\.\/$/, '') : '';
  var href = function (f) { return pre + f; };
  var text = function (f, alt) {
    var a = document.querySelector('header nav a[href="' + href(f) + '"]');
    return a ? (a.firstChild && a.firstChild.nodeType === 3 ? a.firstChild.textContent : a.textContent).trim() : alt;
  };
  var fitxer = (location.pathname.split('/').pop() || 'index.html').replace(/^$/, 'index.html');
  var base = document.querySelector('base') ? document.querySelector('base').getAttribute('href') : '';
  var esLloc = /\/(cims|estacions|refugis|rutes)\/[^/]+$/.test(location.pathname);
  var GRUP = { 'index.html': 'avui', 'neu3d.html': 'mapa', 'muntanya.html': 'munt', 'sortida.html': 'munt', 'clima.html': 'dades', 'glaceres.html': 'dades', 'hidrologia.html': 'dades', 'laboratori.html': 'dades' };
  var actual = esLloc ? 'munt' : (GRUP[fitxer] || 'mes');
  var PEST = [['avui', inici ? inici.getAttribute('href') : './'], ['mapa', href('neu3d.html')], ['munt', href('muntanya.html')], ['dades', href('clima.html')], ['mes', null]];
  var glaceres = {ca: 'Glaceres', es: 'Glaciares', en: 'Glaciers'}[lang] || 'Glaceres';
  var clima = nav.querySelector('a[href="' + href('clima.html') + '"]');
  if (clima && !nav.querySelector('a[href="' + href('glaceres.html') + '"]')) {
    var gel = document.createElement('a');
    gel.className = 'pag'; gel.href = href('glaceres.html'); gel.textContent = glaceres;
    clima.after(gel);
  }
  var PAGS = [
    [T.gDades, [['clima.html', 'clima', text('clima.html', 'Clima')], ['glaceres.html', 'mapa', glaceres], ['hidrologia.html', 'hidrologia', text('hidrologia.html', 'Hidrologia')], ['laboratori.html', 'laboratori', text('laboratori.html', 'Laboratori')]]],
    [T.gMes, [['cronica.html', 'cronica', text('cronica.html', 'Crònica')], ['postals.html', 'postals', T.postals], ['premsa.html', 'premsa', T.premsa]]],
    [T.gMetode, [['com-funciona.html', 'funciona', text('com-funciona.html', 'Com funciona')], ['validacio.html', 'validacio', text('validacio.html', 'Validació')], ['sobre.html', 'sobre', text('sobre.html', 'Sobre')]]]
  ];

  // --- Full inferior genèric (també el poden fer servir les fitxes de zona, punt o cim) ---
  var obert = null, esperaEnrere = false, anarA = null;
  // Si la pàgina canvia l'estat de l'historial mentre hi ha un full obert, es manté la marca del full
  var rs0 = history.replaceState;
  history.replaceState = function (st, t, u) {
    if (obert && history.state && history.state.fa && (st == null || typeof st === 'object')) { st = Object.assign({}, st, { fa: 1 }); }
    return rs0.apply(history, [st, t].concat(arguments.length > 2 ? [u] : []));
  };

  // Altres finestres a pantalla completa (guia d'instal·lació, targeta per compartir): «enrere» les tanca a elles soles
  var capa = null, esperaCapa = false;
  function capaEnrere(tanca) {
    if (!mq.matches) { return function () {}; }
    try {
      // Si ve d'un full que s'acaba de tancar sense tornar enrere (p. ex. «Instal·la l'app» del full «Més»), reaprofita'n l'entrada
      if (!obert && history.state && history.state.fa === 1) { history.replaceState({ fa: 2 }, ''); } else { history.pushState({ fa: 2 }, ''); }
    } catch (e) { return function () {}; }
    capa = tanca;
    return function () {
      if (capa !== tanca) { return; }
      capa = null;
      if (history.state && history.state.fa === 2) { esperaCapa = true; try { history.back(); } catch (e) { esperaCapa = false; } }
    };
  }
  window.addEventListener('popstate', function () {
    if (esperaCapa) { esperaCapa = false; return; }
    if (capa) { var c = capa; capa = null; c(); return; }
    if (esperaEnrere) {   // és el nostre history.back() en tancar un full
      esperaEnrere = false;
      if (anarA && !obert) { var desti = anarA; anarA = null; try { history.scrollRestoration = 'auto'; } catch (e) {} location.href = desti; return; }
      if (obert) { try { history.pushState({ fa: 1 }, ''); } catch (e) {} } else { try { history.scrollRestoration = 'auto'; } catch (e) {} }
      return;
    }
    if (obert) { obert.tanca(false, true); }
    try { history.scrollRestoration = 'auto'; } catch (e) {}
  });
  // Tornar a una pàgina des de la memòria cau del navegador: cap full obert ni pàgina bloquejada
  window.addEventListener('pageshow', function (e) { if (e.persisted && obert) { obert.tanca(true); } document.documentElement.classList.remove('fa-obert'); });
  window.addEventListener('pagehide', function () { try { history.scrollRestoration = 'auto'; } catch (e) {} });
  function obre(contingut, op) {
    op = op || {};
    if (obert) { obert.tanca(true, false, true); }
    var fons = document.createElement('div'); fons.className = 'fa-fons';
    var full = document.createElement('div'); full.className = 'fa-full' + (op.classe ? ' ' + op.classe : '');
    full.setAttribute('role', 'dialog'); full.setAttribute('aria-modal', 'true');
    if (op.titol) { full.setAttribute('aria-label', op.titol); }
    var mansa = document.createElement('div'); mansa.className = 'fa-mansa'; mansa.innerHTML = '<i></i>';
    var cos = document.createElement('div'); cos.className = 'fa-cos';
    cos.appendChild(contingut);
    var tancaB = document.createElement('button'); tancaB.type = 'button'; tancaB.className = 'fa-tanca'; tancaB.setAttribute('aria-label', T.tanca); tancaB.title = T.tanca; tancaB.textContent = '×';
    full.appendChild(mansa); full.appendChild(tancaB); full.appendChild(cos);
    document.body.appendChild(fons); document.body.appendChild(full);
    document.documentElement.classList.add('fa-obert');
    // La resta de la pàgina queda inert mentre el full és obert (lectors de pantalla i teclat)
    // (Després del primer fotograma: «inert» torna a calcular l'estil de tota la pàgina i, fet al moment del toc, el full
    // trigava el doble a sortir als mòbils lents. Els tocs fora del full ja els atura la capa de fons.)
    var inerts = [].filter.call(document.body.children, function (n) { return n !== fons && n !== full && !n.inert && n.tagName !== 'SCRIPT'; });
    var posaInert = function () { if (!fet) { inerts.forEach(function (n) { n.inert = true; }); } };
    requestAnimationFrame(function () { setTimeout(posaInert, 0); });
    // Un enllaç dins del full: primer es tanca (treu l'entrada de l'historial) i després s'hi va; així «enrere» torna on eres
    full.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self') || a.hasAttribute('download')) { return; }
      if (!(history.state && history.state.fa)) { return; }
      var u; try { u = new URL(a.href, location.href); } catch (er) { return; }
      if (u.origin !== location.origin) { return; }
      e.preventDefault();
      setTimeout(function () { anarA = a.href; tanca(); }, 0);   // després dels altres gestors (p. ex. el de l'idioma, que reescriu l'enllaç)
    }, true);
    // El botó «enrere» del mòbil tanca el full (com a les apps) en lloc de sortir de la pàgina
    try {
      history.scrollRestoration = 'manual';
      if (!esperaEnrere && !(history.state && history.state.fa)) { history.pushState({ fa: 1 }, ''); }
    } catch (e) {}
    // Safari d'iPhone antic no respecta overflow:hidden: el fons es fixa i es torna al mateix lloc en tancar
    var ios = /iP(hone|ad|od)/.test(navigator.userAgent) && !(window.CSS && CSS.supports && CSS.supports('overscroll-behavior', 'contain')), yIos = 0;
    if (ios) { yIos = window.scrollY; document.body.style.cssText += ';position:fixed;top:' + (-yIos) + 'px;left:0;right:0;width:100%'; }
    var focusAbans = document.activeElement;
    // Una zona o un punt del mapa (Leaflet) que torna a tenir el focus en tancar el full hi reobre l'etiqueta, que al
    // tàctil es queda enganxada (no hi ha «mouseout»): el focus torna al mapa sencer
    var mapaF = focusAbans && focusAbans !== document.body && focusAbans.closest && focusAbans.closest('.leaflet-container');
    if (mapaF && mapaF !== focusAbans) { focusAbans = mapaF; }
    requestAnimationFrame(function () { requestAnimationFrame(function () { fons.classList.add('si'); full.classList.add('si'); }); });
    var fet = false;
    function tanca(depressa, desDeHistoria, perUnAltre) {
      if (fet) { return; } fet = true;
      // També es treu després del fotograma del tancament (vegeu més amunt); el fons ja no captura els tocs
      var treuInert = function () {
        inerts.forEach(function (n) { n.inert = false; });
        if (focusAbans && focusAbans.focus && !depressa) { try { focusAbans.focus({ preventScroll: true }); } catch (e) {} }
      };
      if (depressa) { treuInert(); } else { requestAnimationFrame(function () { setTimeout(treuInert, 0); }); }
      if (!desDeHistoria && !perUnAltre && history.state && history.state.fa) { esperaEnrere = true; try { history.back(); } catch (e) { esperaEnrere = false; } }
      else if (!esperaEnrere) { try { history.scrollRestoration = 'auto'; } catch (e) {} }
      fons.classList.remove('si'); full.classList.remove('si'); full.style.transform = '';
      fons.style.pointerEvents = 'none'; full.style.pointerEvents = 'none';   // durant l'animació de sortida, els tocs ja van a la pàgina
      document.documentElement.classList.remove('fa-obert');
      if (ios) { ['position', 'top', 'left', 'right', 'width'].forEach(function (k) { document.body.style.removeProperty(k); }); window.scrollTo(0, yIos); }
      document.removeEventListener('keydown', tecla);
      var treu = function () { fons.remove(); full.remove(); if (op.enTancar) { op.enTancar(); } };
      if (depressa || reduit) { treu(); } else { setTimeout(treu, 320); }
      obert = null;
    }
    function tecla(e) {
      if (e.key === 'Escape') { tanca(); return; }
      if (e.key !== 'Tab') { return; }
      // El focus no surt del full (és un diàleg modal)
      var f = [].filter.call(full.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) { return; }
      var pri = f[0], ult = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === pri || !full.contains(document.activeElement))) { e.preventDefault(); ult.focus(); }
      else if (!e.shiftKey && (document.activeElement === ult || !full.contains(document.activeElement))) { e.preventDefault(); pri.focus(); }
    }
    document.addEventListener('keydown', tecla);
    fons.addEventListener('click', function () { tanca(); });
    tancaB.addEventListener('click', function () { tanca(); });
    // Lliscar avall per tancar: des de la nansa, o des del contingut quan ja és a dalt de tot
    var y0 = null, dy = 0, t0 = 0, yAnt = 0, tAnt = 0, vel = 0;
    full.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { return; }
      var desDeCos = cos.contains(e.target);
      if (desDeCos && cos.scrollTop > 0) { y0 = null; return; }
      if (e.target.closest('input, select, textarea, .leaflet-container, .maplibregl-map, canvas')) { y0 = null; return; }
      y0 = yAnt = e.touches[0].clientY; dy = 0; t0 = tAnt = Date.now(); vel = 0;
    }, { passive: true, capture: true });   // capture: Leaflet atura la propagació de touchstart dins de .leaflet-popup
    full.addEventListener('touchmove', function (e) {
      if (y0 == null) { return; }
      var y = e.touches[0].clientY, ara = Date.now();
      // Si el contingut s'ha desplaçat durant el gest, el punt de partida es mou: només tanca quan torna a ser a dalt
      if (cos.scrollTop > 0) { y0 = yAnt = y; tAnt = ara; dy = 0; return; }
      if (ara > tAnt) { vel = (y - yAnt) / (ara - tAnt); yAnt = y; tAnt = ara; }
      dy = Math.max(0, y - y0);
      if (dy > 4) { full.classList.add('arrossega'); full.style.transform = 'translateY(' + dy + 'px)'; if (e.cancelable) { e.preventDefault(); } }
    }, { passive: false });
    full.addEventListener('touchend', function () {
      if (y0 == null) { return; }
      full.classList.remove('arrossega');
      if (dy > Math.min(140, full.offsetHeight * 0.3) || (dy > 30 && vel > 0.5)) { tanca(); } else { full.style.transform = ''; }
      y0 = null;
    });
    full.addEventListener('touchcancel', function () {
      if (y0 == null) { return; }
      full.classList.remove('arrossega'); full.style.transform = ''; y0 = null;
    });
    setTimeout(function () { tancaB.focus({ preventScroll: true }); }, 50);
    obert = { tanca: tanca, full: full, cos: cos };
    return obert;
  }
  window.fullApp = { obre: obre, capa: capaEnrere, tanca: function () { if (obert) { obert.tanca(); } }, actiu: function () { return mq.matches; },
    // Anar a una altra pàgina des d'un full: tanca el full (i la seva entrada de l'historial) i després hi va
    navega: function (url) { if (obert && history.state && history.state.fa) { anarA = url; obert.tanca(); } else { location.href = url; } } };

  // --- Full «Més»: totes les pàgines, idioma, mode fosc, instal·lar ---
  function fullMes() {
    var c = document.createElement('div'); c.className = 'fa-mes';
    var h = '<p class="fa-titol">' + T.full + '</p>';
    if (window.obreCerca) { h += '<button type="button" class="fa-cerca"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.2"/><path d="m15.3 15.3 4.7 4.7"/></svg><span>' + T.cerca + '</span></button>'; }
    PAGS.forEach(function (g) {
      h += '<p class="fa-grup">' + g[0] + '</p><div class="fa-graella">';
      g[1].forEach(function (p) {
        var cur = fitxer === p[0] && !esLloc ? ' aria-current="page"' : '';
        h += '<a href="' + href(p[0]) + '"' + cur + '><span class="fa-ic">' + SVG(IC[p[1]]) + '</span><span>' + p[2] + '</span></a>';
      });
      h += '</div>';
    });
    h += '<div class="fa-ajust">';
    var idi = document.querySelector('header .idiomes');
    if (idi) { h += '<div class="fa-fila"><span>' + T.idioma + '</span><div class="fa-seg fa-idiomes">' + idi.innerHTML + '</div></div>'; }
    h += '<label class="fa-fila"><span class="fa-ic-t">' + SVG(IC.lluna) + T.tema + '</span><input type="checkbox" class="fa-interruptor" role="switch"></label>';
    // So suau quan una xifra de la portada canvia des de l'última visita (app.js, apartat 5). Per defecte, apagat.
    h += '<label class="fa-fila"><span class="fa-ic-t">' + SVG(IC.so) + T.so + '</span><input type="checkbox" class="fa-interruptor fa-so" role="switch"></label>';
    var dins = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if (!dins && document.querySelector('.boto-app')) { h += '<button type="button" class="fa-fila fa-app"><span class="fa-ic-t">' + SVG(IC.app) + T.app + '</span><span aria-hidden="true">›</span></button>'; }
    h += '</div>';
    c.innerHTML = h;
    // Enllaços d'idioma absoluts: el traductor (i18n/idioma.js) no els ha de reescriure amb el prefix de l'idioma actual
    [].forEach.call(c.querySelectorAll('.fa-idiomes a'), function (a) { a.setAttribute('href', a.href); });
    var arrel = document.documentElement;
    var esFosc = function () { var t = arrel.getAttribute('data-tema'); return t ? t === 'fosc' : window.matchMedia('(prefers-color-scheme: dark)').matches; };
    var sw = c.querySelector('.fa-interruptor');
    sw.checked = esFosc();
    var sincr = function () { sw.checked = esFosc(); }, mqFosc = window.matchMedia('(prefers-color-scheme: dark)');
    document.addEventListener('canvitema', sincr);
    mqFosc.addEventListener('change', sincr);
    c._treu = function () { document.removeEventListener('canvitema', sincr); mqFosc.removeEventListener('change', sincr); var b = document.querySelector('.barra-app .ba-mes'); if (b) { b.setAttribute('aria-expanded', 'false'); } };
    sw.addEventListener('change', function () {
      var bt = document.querySelector('header .boto-tema');
      if (bt && esFosc() !== sw.checked) { bt.click(); } else if (!bt) { arrel.setAttribute('data-tema', sw.checked ? 'fosc' : 'clar'); }
    });
    // Canvi d'idioma des del full: es queda al mateix lloc (com el selector de la capçalera)
    [].forEach.call(c.querySelectorAll('.fa-idiomes a'), function (a) {
      a.addEventListener('click', function () { if (a.getAttribute('aria-current') !== 'true') { a.href = a.href.split(/[?#]/)[0] + location.search + location.hash; } });
    });
    var so = c.querySelector('.fa-so');
    try { so.checked = localStorage.getItem('app-so') === '1'; } catch (e) {}
    so.addEventListener('change', function () { try { if (so.checked) { localStorage.setItem('app-so', '1'); } else { localStorage.removeItem('app-so'); } } catch (e) {} });
    var fc = c.querySelector('.fa-cerca');
    if (fc) { fc.addEventListener('click', function () { var o = obert; if (o) { o.tanca(true, false, true); } window.obreCerca(); }); }
    var ap = c.querySelector('.fa-app');
    if (ap) { ap.addEventListener('click', function () { var o = obert; if (o) { o.tanca(); } var b = document.querySelector('.boto-app'); if (b) { b.click(); } }); }
    return c;
  }

  // --- Barra de pestanyes ---
  // «Altres regions» obert a prop de la vora de baix (mòbil girat): la pàgina puja el just perquè el menú es vegi sencer
  var regions = document.getElementById('regions');
  if (regions) { regions.addEventListener('toggle', function () { if (regions.open && mq.matches) { regions.querySelector('.regions-menu').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }); }
  var barra = document.createElement('nav'); barra.className = 'barra-app'; barra.setAttribute('aria-label', T.pestanyes);
  PEST.forEach(function (p) {
    var el = document.createElement(p[1] ? 'a' : 'button');
    if (p[1]) { el.href = p[1]; } else { el.type = 'button'; el.setAttribute('aria-haspopup', 'dialog'); el.setAttribute('aria-expanded', 'false'); }
    el.className = 'ba-' + p[0];
    if (p[0] === actual) { el.setAttribute('aria-current', 'page'); }
    el.innerHTML = '<span class="ba-ic">' + SVG(IC[p[0]]) + '</span><span class="ba-t">' + T[p[0]] + '</span>';
    barra.appendChild(el);
  });
  barra.addEventListener('click', function (e) {
    var el = e.target.closest('a, button'); if (!el) { return; }
    if (el.tagName === 'BUTTON') { e.preventDefault(); var fm = fullMes(); el.setAttribute('aria-expanded', 'true'); obre(fm, { titol: T.full, classe: 'fa-full-mes', enTancar: fm._treu }); return; }
    // Tocar la pestanya on ja ets torna a dalt (com a les apps)
    var desti = new URL(el.href, location.href);
    if (el.getAttribute('aria-current') === 'page' && desti.pathname.replace(/index\.html$/, '') === location.pathname.replace(/index\.html$/, '')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' }); return; }
    // Cada pestanya recorda on la vas deixar (la pàgina i l'alçada), com a les apps: tornar-hi et porta allà mateix.
    // Tocar la pestanya on ja ets des d'una pàgina de dins (un cim, Hidrologia…) et porta a l'inici de la pestanya.
    var g = (el.className.match(/ba-(\w+)/) || [])[1];
    if (!g || g === actual || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
    var m = null; try { m = JSON.parse(sessionStorage.getItem(clauPest(g)) || 'null'); } catch (er) {}
    if (!m || !m.u || Date.now() - m.t > 30 * 60 * 1000) { return; }
    var u; try { u = new URL(m.u, location.href); } catch (er) { return; }
    if (u.origin !== location.origin) { return; }
    try { sessionStorage.setItem('ba-torna', JSON.stringify({ u: u.pathname + u.search, y: m.y, id: m.id, off: m.off })); } catch (er) {}
    if (u.pathname + u.search !== desti.pathname + desti.search) { e.preventDefault(); desaPest(); location.href = u.href; }
  });
  // La pestanya tocada es marca de seguida, abans que arribi la pàgina nova (com a les apps): se sap que el toc ha anat bé.
  // Si al final no es canvia de pàgina (o s'hi torna amb «enrere»), la marca torna on era.
  var tVa = 0, eraA = barra.querySelector('[aria-current]');
  function marcaPest(el) { if (eraA) { eraA.removeAttribute('aria-current'); } if (el) { el.setAttribute('aria-current', 'page'); } }
  function treuVa() {
    clearTimeout(tVa);
    var ara = barra.querySelector('[aria-current]');
    if (ara !== eraA) { if (ara) { ara.removeAttribute('aria-current'); } if (eraA) { eraA.setAttribute('aria-current', 'page'); } }
  }
  barra.addEventListener('click', function (e) {
    var el = e.target.closest('a'); if (!el || el === eraA || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
    treuVa(); marcaPest(el); tVa = setTimeout(treuVa, 8000);
  });
  window.addEventListener('pageshow', treuVa);
  barra.addEventListener('contextmenu', function (e) { e.preventDefault(); });   // mantenir premut una pestanya no obre el menú d'enllaç
  // Memòria de cada pestanya (només durant la sessió i 30 minuts)
  function clauPest(g) { return 'ba-pest:' + lang + ':' + g; }
  // El bloc de dalt de la pantalla es busca quan s'acaba de fer scroll i el navegador està lliure, no en marxar: en
  // sortir de la pàgina, elementFromPoint obligava a recalcular-la tota (~100 ms en un mòbil lent) i retardava el canvi
  // (també l'alçada: llegir scrollY en marxar forçava el mateix càlcul; es desa a cada scroll, que no costa res)
  var posPest = null, tPos = 0, yPest = 0;
  function calculaPos() {
    calculaMig();
    posPest = null;
    if (actual === 'mes' || !mq.matches || !(window.scrollY > 0)) { return; }
    var el = document.elementFromPoint(window.innerWidth / 2, Math.min(window.innerHeight / 3, 220));
    while (el && el !== document.body && !(el.id && el.getBoundingClientRect().height < 4 * window.innerHeight)) { el = el.parentElement; }
    if (el && el.id && el !== document.body && !el.closest('.barra-app, .cap-mini, .salt-fix, .fa-full')) { posPest = { y: window.scrollY, id: el.id, off: el.getBoundingClientRect().top }; }
  }
  // En girar el mòbil, tot el que hi ha més amunt canvia d'alçada i el mapa o el gràfic que miraves marxava de la pantalla.
  // Es recorda el bloc del mig (el més gran que hi cap sencer) i, un cop girat, s'hi torna
  var blocMig = null, girant = false;
  function franja() {   // [dalt, baix] de la part lliure, entre la capçalera plegada i la barra de pestanyes
    var cm = document.querySelector('.cap-mini'), c = cm && cm.offsetHeight ? cm.getBoundingClientRect() : null, b = barra.getBoundingClientRect();
    return [c && document.documentElement.classList.contains('cap-plegada') ? Math.max(0, c.bottom) : 0, b.height ? Math.min(window.innerHeight, b.top) : window.innerHeight];
  }
  function calculaMig() {
    if (girant) { return; }
    blocMig = null;
    if (!mq.matches || !(window.scrollY > 0)) { return; }
    var f = franja(), mig = (f[0] + f[1]) / 2, el = document.elementFromPoint(window.innerWidth / 2, mig), pare;
    if (!el || el === document.body || el === document.documentElement || el.closest('.barra-app, .cap-mini, .salt-fix, .fa-full, .fa-fons, .mapa-gran')) { return; }
    while ((pare = el.parentElement) && pare !== document.body && pare.getBoundingClientRect().height <= f[1] - f[0]) { el = pare; }
    var r = el.getBoundingClientRect();
    if (r.height) { blocMig = { el: el, part: Math.min(1, Math.max(0, (mig - r.top) / r.height)) }; }
  }
  function tornaAlMig() {
    if (!blocMig || !blocMig.el.isConnected || document.querySelector('.mapa-gran')) { return; }
    var f = franja(), r = blocMig.el.getBoundingClientRect(), hi = f[1] - f[0];
    if (!r.height) { return; }
    // Si hi cap, sencer i centrat; si no, el mateix punt del bloc al mig
    var ara = r.height <= hi ? r.top + r.height / 2 : r.top + r.height * blocMig.part, dy = ara - (f[0] + f[1]) / 2;
    if (Math.abs(dy) > 4) { window.scrollBy({ top: dy, behavior: 'instant' }); }
  }
  var mqDret = window.matchMedia('(orientation: portrait)'), tGir = [];
  function acabaGir() { tGir.forEach(clearTimeout); tGir = []; girant = false; }
  if (mqDret.addEventListener) {
    mqDret.addEventListener('change', function () {
      var a = document.activeElement;
      if (!blocMig || (a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) { return; }   // el teclat també pot canviar l'orientació
      acabaGir(); girant = true;
      // Els mapes i els gràfics s'ajusten en diversos temps: es repassa fins que tot és a lloc, o fins que es toca la pantalla
      [60, 350, 900].forEach(function (t) { tGir.push(setTimeout(tornaAlMig, t)); });
      tGir.push(setTimeout(acabaGir, 1000));
    });
    ['touchstart', 'wheel', 'keydown'].forEach(function (t) { window.addEventListener(t, function () { if (girant) { acabaGir(); } }, { passive: true }); });
  }
  window.addEventListener('scroll', function () {
    yPest = window.scrollY; clearTimeout(tPos);
    tPos = setTimeout(function () { if (window.requestIdleCallback) { requestIdleCallback(calculaPos, { timeout: 1000 }); } else { calculaPos(); } }, 300);
  }, { passive: true });
  function desaPest() {
    if (actual === 'mes' || !mq.matches) { return; }
    // A més de l'alçada, el bloc que tens a dalt de la pantalla (amb id): en tornar, els blocs de més amunt encara no han
    // carregat i l'alçada sola et deixaria en un altre lloc
    var y = yPest, m = { u: location.pathname + location.search, y: Math.round(y), t: Date.now() };
    if (y > 0 && posPest && Math.abs(posPest.y - y) < 40) { m.id = posPest.id; m.off = Math.round(posPest.off + posPest.y - y); }
    try { sessionStorage.setItem(clauPest(actual), JSON.stringify(m)); } catch (e) {}
  }
  window.addEventListener('pagehide', desaPest);
  // En arribar a la pàgina des de la barra: torna a l'alçada on eres (abans del primer dibuix; si la pàgina encara
  // no és prou llarga, s'hi torna quan acaben de carregar els blocs; si toques la pantalla, ja no es mou)
  // (si la pàgina s'ha preparat per endavant en tocar l'enllaç, s'espera que es mostri de debò: la nota es desa en el clic)
  (function torna() {
    if (document.prerendering) { document.addEventListener('prerenderingchange', torna, { once: true }); return; }
    var t = null; try { t = JSON.parse(sessionStorage.getItem('ba-torna') || 'null'); sessionStorage.removeItem('ba-torna'); } catch (e) {}
    if (!t || !(t.y > 0) || location.hash || t.u !== location.pathname + location.search || !mq.matches) { return; }
    var html = document.documentElement, toc = false, fi = Date.now() + 4000;
    var para = function () { toc = true; };
    ['touchstart', 'wheel', 'keydown'].forEach(function (n) { window.addEventListener(n, para, { capture: true, passive: true, once: true }); });
    try { history.scrollRestoration = 'manual'; } catch (e) {}
    var pas = function () {
      if (toc || Date.now() > fi) { return; }
      var el = t.id ? document.getElementById(t.id) : null;
      var objectiu = el && el.getClientRects().length ? window.scrollY + el.getBoundingClientRect().top - (t.off || 0) : t.y;
      var max = html.scrollHeight - window.innerHeight, y = Math.max(0, Math.min(objectiu, max));
      if (Math.abs(window.scrollY - y) > 2) { html.style.scrollBehavior = 'auto'; window.scrollTo(0, y); html.style.scrollBehavior = ''; }
      if (max < objectiu && Date.now() < fi) { setTimeout(pas, 150); }
    };
    // Mentre carreguen els gràfics de més amunt, el bloc es manté fix a la pantalla (sense l'ancoratge del navegador,
    // que agafava un altre bloc com a referència); en tocar la pantalla o als 4 s, tot torna a la normalitat
    html.style.overflowAnchor = 'none';
    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () { if (Date.now() < fi) { pas(); } }) : null;
    if (ro) { ro.observe(document.body); }
    var allibera = function () { if (ro) { ro.disconnect(); ro = null; } html.style.overflowAnchor = ''; };
    window.addEventListener('touchstart', allibera, { capture: true, passive: true, once: true });
    window.addEventListener('wheel', allibera, { capture: true, passive: true, once: true });
    setTimeout(allibera, 4000);
    pas();
    if (document.readyState === 'complete') { setTimeout(pas, 60); } else { window.addEventListener('load', function () { setTimeout(pas, 60); }); }
  })();

  // --- Capçalera plegada: barra fina amb el cel de l'hora, la silueta real i el títol ---
  var cap = document.querySelector('header'), mini = null;
  function feMini() {
    mini = document.createElement('div'); mini.className = 'cap-mini';
    var sk = cap.querySelector('svg.muntanyes');
    if (sk) {
      var cl = sk.cloneNode(true);
      [].forEach.call(cl.querySelectorAll('[id]'), function (n) { n.removeAttribute('id'); });
      [].forEach.call(cl.querySelectorAll('text, .sk-et, .sk-nom, g.noms'), function (n) { n.remove(); });
      cl.setAttribute('preserveAspectRatio', 'xMidYMax slice'); cl.removeAttribute('style'); cl.setAttribute('aria-hidden', 'true');
      mini.appendChild(cl);
    }
    var h1 = cap.querySelector('h1');
    var t = document.createElement('span'); t.className = 'cm-titol'; t.textContent = h1 ? h1.textContent.trim() : document.title;
    // Els apartats de la pàgina: el títol és un botó amb l'apartat on ets a sota, i obre la llista en un full. Així a baix només hi ha
    // la barra de pestanyes. L'apartat marcat i els enllaços són els de .salt-font (més amunt)
    var fila = document.querySelector('.salt-font .fila'), enSec = fila ? [].slice.call(fila.querySelectorAll('a')) : [];
    if (enSec.length > 1) {
      var bs = document.createElement('button'), ara = document.createElement('span'), araT = document.createElement('span');
      bs.type = 'button'; bs.className = 'cm-sec'; bs.setAttribute('aria-haspopup', 'dialog');
      ara.className = 'cm-ara'; ara.appendChild(araT); bs.appendChild(t); bs.appendChild(ara); mini.appendChild(bs);
      var posaAra = function () { var a = fila.querySelector('[aria-current]') || enSec[0], n = a.textContent.replace(/\s*→$/, '').trim(); if (araT.textContent !== n) { araT.textContent = n; } };
      posaAra();
      new MutationObserver(posaAra).observe(fila, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-current'] });
      bs.addEventListener('click', function (e) { e.stopPropagation(); obre(fullSeccions(enSec, t.textContent), { titol: t.textContent, classe: 'fa-full-sec' }); });
    } else { t.setAttribute('aria-hidden', 'true'); mini.appendChild(t); }
    var astre = cap.querySelector('.astre');
    if (astre) { var a = astre.cloneNode(true); a.hidden = astre.hidden; a.className = astre.className.replace('astre', 'cm-astre'); a.removeAttribute('style'); mini.appendChild(a); }
    if (window.botoCerca) { var cb = window.botoCerca('cm-cerca'); cb.tabIndex = -1; mini.appendChild(cb); }
    mini.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' }); });
    mini.style.pointerEvents = 'auto';
    document.body.appendChild(mini);
  }
  function fullSeccions(enSec, titol) {
    var c = document.createElement('div'), p = document.createElement('p'), l = document.createElement('div');
    p.className = 'fa-titol'; p.textContent = titol; l.className = 'fa-seccions'; c.appendChild(p); c.appendChild(l);
    // Un cop tancat el full (i la seva entrada de l'historial), es toca l'enllaç de debò: fa el mateix que a la capçalera
    var despres = function (f) { return function () { var fet = false, ves = function () { if (!fet) { fet = true; setTimeout(f, 0); } }; window.addEventListener('popstate', ves, { once: true }); setTimeout(ves, 400); window.fullApp.tanca(); }; };
    var dalt = document.createElement('button'); dalt.type = 'button'; dalt.className = 'fa-dalt'; dalt.textContent = T.dalt;
    dalt.addEventListener('click', despres(function () { window.scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' }); })); l.appendChild(dalt);
    enSec.forEach(function (a) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = a.textContent.trim();
      if (a.hasAttribute('aria-current')) { b.setAttribute('aria-current', 'location'); }
      b.addEventListener('click', despres(function () { a.click(); })); l.appendChild(b);
    });
    return c;
  }
  function colors() {
    if (!mini) { return; }
    // Primer es llegeix tot i només s'escriu el que ha canviat: cada escriptura a la barra (encara que fos el mateix color)
    // feia recalcular els estils de tota la pàgina, i això passava diverses vegades per segon mentre es feia scroll
    var cs = getComputedStyle(cap), nous = ['--cel0', '--cel1', '--cel2', '--cel3', '--m0a', '--m0b', '--m1a', '--m1b', '--m2a', '--m2b', '--mneu', '--nc'].map(function (v) {
      return [v, cs.getPropertyValue(v).trim()];
    });
    var fets = mini._colors || (mini._colors = {});
    nous.forEach(function (p) { if (p[1] && fets[p[0]] !== p[1]) { fets[p[0]] = p[1]; mini.style.setProperty(p[0], p[1]); } });
    var astre = cap.querySelector('.astre'), ca = mini.querySelector('.cm-astre');
    if (astre && ca) {
      var cn = astre.className.replace('astre', 'cm-astre');
      if (ca.className !== cn) { ca.className = cn; }
      if (ca.hidden !== astre.hidden) { ca.hidden = astre.hidden; }
    }
  }

  var muntat = false, io = null;
  function munta() {
    if (muntat) { return; } muntat = true;
    document.documentElement.classList.add('app-mobil');
    document.body.appendChild(barra);
    // Portada: la barra de la pàgina d'abans s'ha mantingut quieta durant la transició (index.html); ara ja hi és la nova
    if (window.vtBarra) {
      var vb = window.vtBarra; window.vtBarra = null;
      var altres = document.getAnimations().filter(function (a) { return a !== vb && a.effect && /^::view-transition/.test(a.effect.pseudoElement || ''); });
      Promise.all(altres.map(function (a) { return a.finished.catch(function () {}); })).then(function () { try { vb.cancel(); } catch (e) {} });
    }
    if (cap && !mini) { feMini(); }
    if (cap && mini && 'IntersectionObserver' in window) {
      io = new IntersectionObserver(function (es) {
        var plega = !es[es.length - 1].isIntersecting;
        if (plega) { colors(); }
        document.documentElement.classList.toggle('cap-plegada', plega);
      }, { rootMargin: '-64px 0px 0px 0px' });
      io.observe(cap);
      // El cel de la capçalera canvia cada 5 minuts (scripts/cel.js): la barra plegada el segueix
      if (!mini._obs && 'MutationObserver' in window) {
        var pend = false;
        mini._obs = new MutationObserver(function () { if (pend || !document.documentElement.classList.contains('cap-plegada')) { return; } pend = true; setTimeout(function () { pend = false; colors(); }, 400); });
        mini._obs.observe(cap, { attributes: true, attributeFilter: ['style', 'class', 'hidden'], subtree: true });
      }
    }
  }
  function desmunta() {
    if (!muntat) { return; } muntat = false;
    document.documentElement.classList.remove('app-mobil', 'cap-plegada');
    barra.remove(); if (io) { io.disconnect(); io = null; }
    if (obert) { obert.tanca(); }
  }
  // Salts a #seccio (enllaços de la pàgina o en obrir-la amb #…): el desplaçament suau calcula el destí al principi, però
  // mentre baixa es carreguen imatges i blocs de més amunt que canvien d'alçada, i el títol quedava tapat per la capçalera
  // plegada (o lluny de la secció). Quan el desplaçament s'atura, es recol·loca a lloc. Si l'usuari toca la pantalla, res.
  var ajust = null;
  function recolloca(id) {
    if (!id) { return; }
    var el = null; try { el = document.getElementById(decodeURIComponent(id)); } catch (e) {}
    if (!el) { return; }
    if (ajust) { ajust.para(); }
    var t0 = Date.now(), yAbans = -1, quiet = 0, fets = 0, temps = null;
    var para = function () { clearInterval(temps); ['touchstart', 'mousedown', 'wheel', 'keydown'].forEach(function (n) { window.removeEventListener(n, para, true); }); ajust = null; };
    ['touchstart', 'mousedown', 'wheel', 'keydown'].forEach(function (n) { window.addEventListener(n, para, { capture: true, passive: true }); });
    temps = setInterval(function () {
      if (Date.now() - t0 > 6000) { para(); return; }
      var y = window.scrollY; quiet = Math.abs(y - yAbans) < 1 ? quiet + 1 : 0; yAbans = y;
      if (quiet < 2 || !el.getClientRects().length) { return; }
      var html = document.documentElement;
      var vol = (parseFloat(getComputedStyle(html).scrollPaddingTop) || 0) + (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);
      var d = el.getBoundingClientRect().top - vol, max = html.scrollHeight - window.innerHeight;
      if (Math.abs(d) > 6 && !(d > 0 && y >= max - 2) && fets < 4) {
        fets++; html.style.scrollBehavior = 'auto'; window.scrollTo(0, Math.max(0, Math.min(max, y + d))); html.style.scrollBehavior = ''; quiet = 0;
      } else if (Date.now() - t0 > 1500) { para(); }
    }, 120);
    ajust = { para: para };
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (a && !e.defaultPrevented && a.hash.length > 1 && a.pathname === location.pathname && a.search === location.search) { recolloca(a.hash.slice(1)); }
  });
  if (location.hash.length > 1) { window.addEventListener('load', function () { recolloca(location.hash.slice(1)); }); }


  function aplica() {
    // En girar el mòbil, les finestretes de mapa obertes en l'altre mode es tanquen (no queden fora de lloc)
    [].forEach.call(document.querySelectorAll('.leaflet-popup:not(.fa-pop) .leaflet-popup-close-button'), function (b) { b.click(); });
    if (mq.matches) { munta(); } else { desmunta(); }
  }
  // comu.js va al final del <body>: la barra es munta de seguida (abans del primer dibuix, gràcies al <link rel="expect">)
  if (document.body) { aplica(); } else { document.addEventListener('DOMContentLoaded', aplica); }
  if (mq.addEventListener) { mq.addEventListener('change', aplica); }
})();

// App instal·lada a l'iPhone/iPad: la barra de l'hora i la bateria és transparent (black-translucent) i la capçalera
// hi passa per sota. En fer scroll, el text de la pàgina hi quedaria darrere: una franja fixa del color de dalt del cel
// de la capçalera (--cel0, que scripts/cel.js canvia amb l'hora) la tapa. Fora de l'app, env(safe-area-inset-top) és 0.
(function () {
  var dins = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!dins) { return; }
  function posa() {
    if (!document.body || document.querySelector('.franja-estat')) { return; }
    var f = document.createElement('div'); f.className = 'franja-estat'; f.setAttribute('aria-hidden', 'true');
    document.body.appendChild(f);
    var cap = document.querySelector('body > header');
    if (!cap) { return; }
    var ultim = '';
    var color = function () {
      var c = cap.style.getPropertyValue('--cel0').trim();
      if (c && c !== ultim) { ultim = c; f.style.background = c; }
    };
    color();
    if (window.MutationObserver) { new MutationObserver(color).observe(cap, { attributes: true, attributeFilter: ['style'] }); }
  }
  if (document.body) { posa(); } else { document.addEventListener('DOMContentLoaded', posa); }
})();

// App instal·lada: estirar avall des de dalt de tot recarrega la pàgina (com a les apps; dins de l'app no hi ha botó
// de recarregar). Només quan ja ets a dalt, amb un dit i cap avall; mai des d'un mapa, un gràfic, un camp o un full.
(function () {
  var dins = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!dins || !('ontouchstart' in window)) { return; }
  var html = document.documentElement;
  html.classList.add('app-instal');
  var FORA = 'input, select, textarea, [contenteditable], .leaflet-container, .maplibregl-map, canvas, .fa-full, .fa-fons, #portada, .barra-app, .presenta, .tg-fons';
  var LL = 64, ind = null, y0 = null, x0 = 0, d = 0, actiu = false;
  function fes() {
    ind = document.createElement('div'); ind.className = 'ptr'; ind.setAttribute('aria-hidden', 'true');
    ind.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/></svg>';
    document.body.appendChild(ind);
  }
  function posa(v) { ind.style.transform = 'translate(-50%, ' + v + 'px)'; ind.firstChild.style.transform = 'rotate(' + Math.round(v * 4.2) + 'deg)'; ind.style.opacity = Math.min(1, v / 36); }
  document.addEventListener('touchstart', function (e) {
    y0 = null; actiu = false; d = 0;
    if (!html.classList.contains('app-mobil') || html.classList.contains('fa-obert') || e.touches.length !== 1 || window.scrollY > 0) { return; }
    if (e.target.closest && e.target.closest(FORA)) { return; }
    var p = document.getElementById('portada'); if (p && !p.hidden) { return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    if (y0 == null) { return; }
    if (e.touches.length !== 1) { y0 = null; acaba(false); return; }
    var dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (!actiu) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { y0 = null; return; }   // gest horitzontal (carrusel, comparador)
      if (dy < -4 || window.scrollY > 0) { y0 = null; return; }
      if (dy < 10) { return; }
      actiu = true; if (!ind) { fes(); } ind.classList.remove('torna', 'carrega');
    }
    d = Math.max(0, Math.min(110, (dy - 10) * 0.5));
    posa(d); ind.classList.toggle('llest', d >= LL);
  }, { passive: true });
  function acaba(recarrega) {
    if (!ind) { return; }
    ind.classList.add('torna');
    if (recarrega) { ind.classList.add('carrega'); posa(LL * 0.8); if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) {} } setTimeout(function () { location.reload(); }, 220); }
    else { ind.classList.remove('llest'); posa(0); }
  }
  document.addEventListener('touchend', function () { if (y0 == null) { return; } y0 = null; if (actiu) { actiu = false; acaba(d >= LL); } }, { passive: true });
  document.addEventListener('touchcancel', function () { if (y0 == null) { return; } y0 = null; if (actiu) { actiu = false; acaba(false); } }, { passive: true });
})();

// Al mòbil, les finestretes dels mapes (punt, zona, estació XEMA, observació, simulador) pugen des de baix en un full
// que es tanca lliscant avall, en lloc de quedar enganxades al mapa tapant-lo. El contingut i els botons són els mateixos
// (es mou la finestreta de Leaflet sencera dins del full, així els clics delegats continuen funcionant).
(function () {
  function pega() {
    var L = window.L;
    if (!L || !L.Popup || L.Popup.prototype._faPegat) { return; }
    var P = L.Popup.prototype, onAdd0 = P.onAdd, onRemove0 = P.onRemove, inici0 = P._initLayout;
    P._faPegat = true;
    // La creu dels globus, en l'idioma de la pàgina per als lectors de pantalla (Leaflet hi posa «Close popup»)
    P._initLayout = function () {
      inici0.apply(this, arguments);
      if (this._closeButton) { this._closeButton.setAttribute('aria-label', { es: 'Cerrar', en: 'Close' }[(document.documentElement.lang || 'ca').slice(0, 2)] || 'Tanca'); }
    };
    P.onAdd = function (map) {
      var fa = window.fullApp;
      if (!fa || !fa.actiu() || this.options.fullApp === false) { return onAdd0.call(this, map); }
      var autoPan = this.options.autoPan;
      this.options.autoPan = false;   // només mentre s'afegeix: si després el mapa passa a > 700 px, la finestreta normal ha de tornar a encabir-se
      onAdd0.call(this, map);
      this.options.autoPan = autoPan;
      var pop = this, c = this._container;
      c.classList.add('fa-pop');
      var envol = document.createElement('div'); envol.className = 'fa-pop-envol';
      envol.appendChild(c);
      var tit = { ca: 'Detalls del punt', es: 'Detalles del punto', en: 'Point details' }[(document.documentElement.lang || 'ca').slice(0, 2)] || 'Detalls';
      this._fa = fa.obre(envol, { titol: tit, classe: 'fa-full-pop', enTancar: function () { pop._fa = null; if (map.hasLayer(pop)) { map.closePopup(pop); } } });
    };
    P.onRemove = function (map) {
      var f = this._fa; this._fa = null;
      if (f) { f.tanca(); }
      return onRemove0.call(this, map);
    };
    // Si el mapa es mou mentre el full és obert, Leaflet no ha de recol·locar la finestreta (és dins del full)
    var upd0 = P._updatePosition;
    P._updatePosition = function () { if (this._fa) { return; } return upd0.apply(this, arguments); };
    var pan0 = P._adjustPan;
    P._adjustPan = function () { if (this._fa) { return; } return pan0.apply(this, arguments); };
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', pega); } else { pega(); }
  window.addEventListener('load', pega);
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'SCRIPT') { pega(); } }, true);
  if (window.quanScripts) { window.quanScripts(pega); }   // index.html: Leaflet arriba amb carregaScripts, sovint després de 'load'
})();

// Botons dels mapes de Leaflet en català (de sèrie: «Zoom in», «Zoom out», «Layers»); a es/ i en/ els tradueix i18n/idioma.js
(function () {
  if ((document.documentElement.lang || 'ca').slice(0, 2) !== 'ca') { return; }
  function pega() {
    var C = window.L && window.L.Control;
    if (!C || !C.Zoom || !C.Layers || C._enCatala) { return; }
    C._enCatala = true;
    C.Zoom.mergeOptions({ zoomInTitle: 'Apropa', zoomOutTitle: 'Allunya' });
    var inici = C.Layers.prototype._initLayout;
    C.Layers.prototype._initLayout = function () { inici.apply(this, arguments); this._layersLink.title = 'Capes'; };
  }
  pega();
  document.addEventListener('DOMContentLoaded', pega);
  document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'SCRIPT') { pega(); } }, true);
  if (window.quanScripts) { window.quanScripts(pega); }
})();

/* QA mòbil: codi */
// Un enllaç dins d'un full que només canvia el # (p. ex. «Fitxa completa del punt» a muntanya.html) no recarrega la
// pàgina: el full es quedava obert tapant la fitxa nova.
(function () {
  function tancaFull() { if (window.fullApp && window.fullApp.tanca) { window.fullApp.tanca(); } }
  window.addEventListener('hashchange', tancaFull);
})();
// ===== QA mòbil: muntanya =====
// Control de capes de Leaflet amb el dit: el toc dispara primer un «mouseenter» que desplega la llista i el clic que
// ve darrere cau sobre una capa de la llista (la tria sense voler) i el control es torna a plegar; i un cop obert, cada
// toc a una capa la torna a «desplegar» i Leaflet n'anul·la el clic. Després d'un toc, s'ignoren aquests esdeveniments
// de ratolí simulats: el clic al botó de capes la desplega i el clic a una capa la tria. Amb el ratolí no canvia res.
(function () {
  var tocat = 0;
  document.addEventListener('touchstart', function (e) {
    if (e.target.closest && e.target.closest('.leaflet-control-layers')) { tocat = Date.now(); }
  }, { capture: true, passive: true });
  // Leaflet escolta el «mouseenter»/«mouseleave» com a «mouseover»/«mouseout»
  ['mouseover', 'mouseout'].forEach(function (tipus) {
    document.addEventListener(tipus, function (e) {
      if (Date.now() - tocat < 1000 && e.target.closest && e.target.closest('.leaflet-control-layers')) { e.stopPropagation(); }
    }, true);
  });
})();

// Un enllaç d'un full inferior que porta a un altre lloc de la mateixa pàgina (p. ex. «Fitxa completa del punt →» del
// mapa de la fitxa, que és muntanya.html#punt=…) tanca el full: si no, la fitxa nova queda tapada i la pàgina bloquejada.
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('.fa-full a[href]');
  if (!a || a.target === '_blank' || e.defaultPrevented || !window.fullApp) { return; }
  var u = new URL(a.href, location.href);
  if (u.origin === location.origin && u.pathname === location.pathname && u.search === location.search && u.hash) {
    // L'entrada de l'historial del full (botó enrere) se substitueix per la del # nou: si no, en tancar el full es tornaria
    // enrere i es desfaria l'enllaç
    if (history.state && history.state.fa && u.hash !== location.hash) { e.preventDefault(); location.replace(u.href); }
    window.fullApp.tanca();
  }
});

// Mapes de Leaflet dins de la pàgina, al mòbil: amb un dit es fa scroll de la pàgina (abans el mapa s'enduia el gest
// i un mapa de mitja pantalla feia de paret); amb dos dits es mou i s'apropa el mapa. Tocar-lo continua funcionant
// igual. Si s'arrossega amb un dit, un avís ho recorda. No s'aplica als mapes dins d'un full inferior ni als que
// ocupen gairebé tota la pantalla, ni a l'ordinador. Un mapa en pot sortir amb l'opció { dosDits: false }.
(function () {
  // També amb el mòbil girat (més de 700 px d'ample): allà el mapa omple la pantalla i, amb un dit, no es podia passar de llarg
  var mq = window.matchMedia('(max-width: 700px), (pointer: coarse) and (max-height: 500px)');
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var AVIS = { ca: 'Fes servir dos dits per moure el mapa', es: 'Usa dos dedos para mover el mapa', en: 'Use two fingers to move the map' }[lang] || 'Fes servir dos dits per moure el mapa';
  var mapes = [];
  function cal(m) {
    var c = m.getContainer();
    return mq.matches && document.body.contains(c) && !c.closest('.fa-full') && !m._mgObert &&
      c.offsetHeight < window.innerHeight * 0.85;
  }
  function aplica(m) {
    if (!m.dragging || m._qaSenseDrag === undefined) { return; }
    var si = cal(m);
    if (si && m.dragging.enabled()) { m.dragging.disable(); m._qaDosDits = true; }
    else if (!si && m._qaDosDits) { m.dragging.enable(); m._qaDosDits = false; }
    if (window.mapaGran) { window.mapaGran.boto(m, si || !!m._mgObert); }
  }
  function totes() { mapes.forEach(aplica); }
  function prepara(m) {
    if (m._qaSenseDrag !== undefined || !m.dragging || !m.options.dragging || m.options.dosDits === false) { return; }
    m._qaSenseDrag = false; mapes.push(m);
    var c = m.getContainer(), avis = null, temps = null, y0 = null;
    c.addEventListener('touchstart', function (e) { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; if (e.touches.length > 1) { amaga(); } }, { passive: true });
    c.addEventListener('touchmove', function (e) {
      if (!m._qaDosDits || y0 == null || e.touches.length !== 1 || Math.abs(e.touches[0].clientY - y0) < 12) { return; }
      y0 = null;
      if (!avis) { avis = document.createElement('div'); avis.className = 'qa-dos-dits'; avis.setAttribute('aria-hidden', 'true'); avis.textContent = AVIS; c.appendChild(avis); }
      avis.classList.add('si'); clearTimeout(temps); temps = setTimeout(amaga, 1300);
    }, { passive: true });
    function amaga() { if (avis) { avis.classList.remove('si'); } }
    m.on('unload', function () { var i = mapes.indexOf(m); if (i >= 0) { mapes.splice(i, 1); } });
    // El contenidor pot no tenir encara la mida final (pestanyes amagades, càrrega): es torna a mirar en mostrar-se
    m.on('resize', function () { aplica(m); });
    setTimeout(function () { aplica(m); }, 0);
  }
  // Per als mapes creats abans de DOMContentLoaded (p. ex. llocs.js de les fitxes), que no passen pel ganxo d'inici
  window.mapaDosDits = prepara;
  window.mapaDosDitsAplica = aplica;
  function pega() {
    var L = window.L;
    if (!L || !L.Map || L.Map._qaDosDits) { return; }
    L.Map._qaDosDits = true;
    L.Map.addInitHook(function () { prepara(this); });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', pega); } else { pega(); }
  window.addEventListener('load', pega);
  if (mq.addEventListener) { mq.addEventListener('change', totes); }
  window.addEventListener('resize', totes);
})();
// ===== Mapes a pantalla completa al mòbil =====
// Els mapes de dins de la pàgina (que al mòbil es mouen amb dos dits) porten un botó ⤢ que els obre a tota la pantalla:
// allà es mouen amb un dit, com una app de mapes, i hi ha el botó «On soc» (GPS). La × o el botó enrere del mòbil el
// tornen al seu lloc, a la mateixa posició de la pàgina. Tocar el mapa continua obrint el full del punt per sobre.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = {
    ca: { obre: 'Amplia el mapa a tota la pantalla', tanca: 'Tanca el mapa gran', soc: 'On soc', cerca: 'Buscant la teva posició…', fora: 'Ets fora d’aquest mapa', sense: 'No s’ha pogut saber on ets (permís o senyal GPS)' },
    es: { obre: 'Amplía el mapa a toda la pantalla', tanca: 'Cierra el mapa grande', soc: 'Dónde estoy', cerca: 'Buscando tu posición…', fora: 'Estás fuera de este mapa', sense: 'No se ha podido saber dónde estás (permiso o señal GPS)' },
    en: { obre: 'Expand the map to full screen', tanca: 'Close the full-screen map', soc: 'Where am I', cerca: 'Finding your position…', fora: 'You are outside this map', sense: 'Could not get your position (permission or GPS signal)' }
  }[lang] || null;
  if (!T) { return; }
  var SVG = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var IC_OBRE = '<svg ' + SVG + '><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
  var IC_TANCA = '<svg ' + SVG + '><path d="M18 6 6 18M6 6l12 12"/></svg>';
  var IC_SOC = '<svg ' + SVG + '><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';
  var obert = null, scrollY0 = 0, pares = [], gps = null, despres = null, tornant = false;

  function avisa(m, text, ms) {
    var c = m.getContainer(), a = c.querySelector('.mg-avis');
    if (!a) { a = document.createElement('div'); a.className = 'mg-avis'; a.setAttribute('role', 'status'); c.appendChild(a); }
    a.textContent = text; a.classList.add('si'); clearTimeout(a._t);
    if (ms) { a._t = setTimeout(function () { a.classList.remove('si'); }, ms); }
  }
  function amagaAvis(m) { var a = m.getContainer().querySelector('.mg-avis'); if (a) { a.classList.remove('si'); } }

  // Un pare amb transform/filter/contain fa que position: fixed quedi tancat dins seu: mentre el mapa és gran, es treuen
  function alliberaPares(c) {
    for (var e = c.parentElement; e && e !== document.body; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.transform !== 'none' || cs.filter !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none') || /paint|layout|strict|content/.test(cs.contain || '') ||
          cs.willChange.indexOf('transform') >= 0 || cs.zIndex !== 'auto' || cs.isolation === 'isolate' || (cs.contentVisibility && cs.contentVisibility !== 'visible')) {
        e.classList.add('mg-pare'); pares.push(e);
      }
    }
  }

  // Part del mapa que els controls deixen lliure: [esquerra, dalt, dreta, baix], en píxels des de cada vora.
  // Dret, els botons de baix treuen alçada; girat, són dues columnes i treuen amplada. A dalt hi pot haver la tira del gruix (.gx-tira) o la de dibuixar una ruta (.rt-tira)
  function marges(m) {
    var c = m.getContainer(), M = [10, 10, 10, 10];
    if (!c.classList.contains('mapa-gran')) { return [0, 0, 0, 0]; }   // abans de mesurar res: es crida a cada moviment del mapa
    var q = c.getBoundingClientRect();
    [].forEach.call(c.querySelectorAll('.gx-tira, .rt-tira, .mg-tanca, .leaflet-top .leaflet-control'), function (e) {
      var r = e.getBoundingClientRect(); if (!r.width || !r.height || e.classList.contains('leaflet-control-layers-expanded')) { return; }
      if (/\b(gx|rt)-tira\b/.test(e.className)) { M[1] = Math.max(M[1], r.bottom - q.top + 10); }
      else if (q.height >= q.width) { M[3] = Math.max(M[3], q.bottom - r.top + 10); }
      else if (r.left - q.left < q.width / 2) { M[0] = Math.max(M[0], r.right - q.left + 8); }
      else { M[2] = Math.max(M[2], q.right - r.left + 8); }
    });
    return M;
  }

  // m.mgEnquadra (opcional, el mapa de la portada): torna la funció que enquadra el que es mirava, o null si l'usuari s'havia apropat
  function obre(m) {
    if (obert) { return; }
    var c = m.getContainer(), centre = m.getCenter(), zoom = m.getZoom(), enquadra = m.mgEnquadra && m.mgEnquadra();
    obert = m; m._mgObert = true; scrollY0 = window.scrollY;
    alliberaPares(c);
    document.documentElement.classList.add('mapa-gran-obert');
    c.classList.add('mapa-gran');
    if (window.mapaDosDitsAplica) { window.mapaDosDitsAplica(m); }
    if (m.dragging && !m.dragging.enabled() && m.options.dragging !== false) { m.dragging.enable(); }
    recorda('manual'); history.pushState({ mg: 1 }, ''); recorda('auto');   // «manual» es queda a l'entrada on es tornarà en tancar (vegeu aLloc)
    requestAnimationFrame(function () { m.invalidateSize({ animate: false }); if (enquadra) { enquadra(); } else { m.setView(centre, zoom, { animate: false }); } });
    var t = c.querySelector('.mg-tanca'); if (t) { t.focus({ preventScroll: true }); }
  }
  // fet: el que s'ha de fer amb el mapa ja petit (p. ex. mostrar la fitxa de sota), un cop l'historial ha tornat enrere
  function tanca(desHistorial, fet) {
    var m = obert;
    if (!m) { if (typeof fet === 'function') { fet(); } return; }
    var c = m.getContainer(), centre = m.getCenter(), zoom = m.getZoom(), enquadra = m.mgEnquadra && m.mgEnquadra();
    obert = null; m._mgObert = false;
    paraGps();
    amagaAvis(m);
    c.classList.remove('mapa-gran');
    document.documentElement.classList.remove('mapa-gran-obert');
    pares.forEach(function (e) { e.classList.remove('mg-pare'); }); pares = [];
    m.closePopup();
    if (window.mapaDosDitsAplica) { window.mapaDosDitsAplica(m); }
    m.invalidateSize({ animate: false }); if (enquadra) { enquadra(); } else { m.setView(centre, zoom, { animate: false }); }
    aY0();
    var b = c.querySelector('.mg-obre'); if (b) { b.focus({ preventScroll: true }); }
    if (!desHistorial && history.state && history.state.mg) { despres = typeof fet === 'function' ? fet : null; tornant = !despres; history.back(); }
    else if (typeof fet === 'function') { fet(); }
  }
  // Amb una adreça que porta #secció, en tornar enrere el navegador comença a desplaçar la pàgina fins a la secció (a poc a poc:
  // scroll-behavior: smooth) i el mapa que es mirava quedava fora de la vista. Tornar-la on era no n'hi ha prou: el desplaçament
  // ja en marxa encara la movia uns quants píxels. Amb «manual» no arrenca. Chrome ho mira després del popstate, i el popstate
  // dels fulls (fullApp) hi torna a posar «auto»: per això es repeteix aquí i no es desfà fins al fotograma següent
  function recorda(com) { try { history.scrollRestoration = com; } catch (e) {} }
  function aY0() { window.scrollTo({ top: scrollY0, left: 0, behavior: 'instant' }); }
  function aLloc(fet) {
    recorda('manual'); aY0();
    requestAnimationFrame(function () { aY0(); recorda('auto'); if (fet) { fet(); } });
  }
  window.addEventListener('popstate', function () {
    if (despres) { var f = despres; despres = null; aLloc(f); return; }
    if (tornant) { tornant = false; aLloc(); return; }
    if (obert && !(history.state && history.state.mg) && !(history.state && history.state.fa)) { tanca(true); aLloc(); }
  });
  // En tornar a la pàgina des del 3D o d'una altra regió, l'entrada de l'historial encara deia «mapa gran» amb el mapa petit, i després calia
  // prémer «enrere» dues vegades per tancar-lo
  window.addEventListener('pageshow', function () { if (!obert && history.state && history.state.mg) { history.replaceState(null, ''); } });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && obert && !document.documentElement.classList.contains('fa-obert')) { tanca(); }
  });

  // On soc: un punt blau amb el cercle de precisió; el primer cop hi va, després només el mou
  function paraGps() {
    if (!gps) { return; }
    if (gps.id != null) { navigator.geolocation.clearWatch(gps.id); }
    if (gps.capa) { gps.capa.remove(); }
    if (gps.boto) { gps.boto.classList.remove('actiu', 'cerca'); }
    gps = null;
  }
  function soc(m, boto) {
    if (gps) { paraGps(); amagaAvis(m); return; }
    if (!navigator.geolocation) { avisa(m, T.sense, 3000); return; }
    gps = { boto: boto, capa: L.layerGroup().addTo(m), ll: undefined, primer: true };
    boto.classList.add('cerca'); avisa(m, T.cerca, 0);
    var g = gps;
    g.id = navigator.geolocation.watchPosition(function (pos) {
      if (gps !== g) { return; }
      var ll = L.latLng(pos.coords.latitude, pos.coords.longitude), prec = Math.min(pos.coords.accuracy || 0, 2000);
      g.ll = ll; boto.classList.remove('cerca'); boto.classList.add('actiu');
      g.capa.clearLayers();
      L.circle(ll, { radius: prec, weight: 1, color: '#2563eb', fillColor: '#2563eb', fillOpacity: 0.12, interactive: false }).addTo(g.capa);
      L.circleMarker(ll, { radius: 8, weight: 3, color: '#fff', fillColor: '#2563eb', fillOpacity: 1, interactive: false, className: 'mg-jo' }).addTo(g.capa);
      if (g.primer) {
        g.primer = false;
        var lim = m.mgAmbit || m.options.maxBounds;
        if (lim && !L.latLngBounds(lim).contains(ll)) { avisa(m, T.fora, 3000); }
        else { amagaAvis(m); m.setView(ll, Math.max(m.getZoom(), 13)); }
      }
    }, function () {
      if (gps !== g) { return; }
      paraGps(); avisa(m, T.sense, 3500);
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 20000 });
  }

  function boto(cls, html, titol, fer) {
    var b = L.DomUtil.create('button', 'mg-boto ' + cls);
    b.type = 'button'; b.innerHTML = html; b.title = titol; b.setAttribute('aria-label', titol);
    L.DomEvent.disableClickPropagation(b);
    L.DomEvent.on(b, 'click', function (e) { L.DomEvent.preventDefault(e); fer(b); });
    return b;
  }
  // En girar el mòbil, el mapa que ensenyava la zona sencera la torna a ensenyar sencera (mgEnquadra mira com era abans de girar:
  // Leaflet encara no ha llegit la mida nova). Si t'hi havies apropat, no es toca
  var girables = [], mqDret = window.matchMedia('(orientation: portrait)');
  if (mqDret.addEventListener) {
    mqDret.addEventListener('change', function () {
      girables.forEach(function (m) {
        var f = m.mgEnquadra && m.mgEnquadra(); if (!f) { return; }
        setTimeout(function () { if (girables.indexOf(m) >= 0) { m.invalidateSize({ animate: false }); f(); } }, 250);
      });
    });
  }
  var Control = null;
  function controls(m) {
    if (m._mgCtrl || !window.L || !L.Control) { return; }
    Control = Control || L.Control.extend({
      options: { position: 'topleft' },
      onAdd: function (map) {
        var d = L.DomUtil.create('div', 'leaflet-bar mg-ctrl');
        d.appendChild(boto('mg-obre', IC_OBRE, T.obre, function () { obre(map); }));
        d.appendChild(boto('mg-soc', IC_SOC, T.soc, function (b) { soc(map, b); }));
        return d;
      }
    });
    m._mgCtrl = new Control().addTo(m);
    girables.push(m); m.on('unload', function () { var i = girables.indexOf(m); if (i >= 0) { girables.splice(i, 1); } });
    var t = boto('mg-tanca', IC_TANCA, T.tanca, function () { tanca(); });
    m.getContainer().appendChild(t);
  }
  window.mapaGran = {
    // Mapes que s'obren amb tot un àmbit a la vista: mentre es vegi sencer, en ampliar, tancar o girar el mòbil es torna a veure sencer
    encaixa: function (m, limits) {
      m.mgEnquadra = function () {
        var on = L.latLngBounds(limits);
        if (!m.getBounds().contains(on)) { return null; }
        return function () {
          var g = marges(m).map(function (x) { return Math.max(x, 8); });
          m.fitBounds(on, { animate: false, paddingTopLeft: [g[0], g[1]], paddingBottomRight: [g[2], g[3]] });
        };
      };
    },
    // El crida «dos dits» cada cop que decideix si el mapa és dins de la pàgina al mòbil
    boto: function (m, si) {
      if (si) { controls(m); }
      if (m._mgCtrl) { m.getContainer().classList.toggle('mg-pot', !!si); }
    },
    // Mapes que no passen per «dos dits» (el de la portada es mou amb un dit: hi va amb dosDits: false)
    afegeix: function (m) { controls(m); m.getContainer().classList.add('mg-pot'); },
    obre: obre,
    marges: marges,
    // Tanca el mapa gran (si n'hi ha) i després fa fet()
    tanca: function (fet) { tanca(false, fet); },
    obert: function () { return !!obert; }
  };
  if (window.mapaPortada) { window.mapaGran.afegeix(window.mapaPortada); }
})();
// ===== QA mòbil: rutes i sortida (només amb html.app-mobil; a l'ordinador no canvia res) =====
// Pestanyes enganxades (A la muntanya): en canviar de pestanya amb la barra enganxada a dalt, es torna al principi del
// panell nou (si no, quedaves al mig del panell o més avall del final si era més curt).
(function () {
  [].forEach.call(document.querySelectorAll('.grup-pest'), function (cont) {
    var barra = cont.querySelector('.pest-barra:not(.dins)'); if (!barra) { return; }
    barra.addEventListener('click', function (ev) {
      if (!document.documentElement.classList.contains('app-mobil') || !ev.target.closest('[data-pest]')) { return; }
      var r = barra.getBoundingClientRect(), c = cont.getBoundingClientRect();
      // Amb la barra a baix (mode una mà), es torna al principi del grup sota la capçalera plegada
      var dalt = barra.classList.contains('pb-baix') ? (document.querySelector('.cap-mini') || { offsetHeight: 0 }).offsetHeight : (parseFloat(getComputedStyle(barra).top) || 0);
      if (r.top - c.top > 12) { window.scrollTo({ top: window.scrollY + c.top - dalt, behavior: 'auto' }); }
    });
  });
})();
// Al mòbil (i a les tauletes), el comparador «Abans i ara» deixa passar el desplaçament vertical de la pàgina (estil.css: touch-action pan-y).
// Si el dit començava sobre la imatge però era per fer scroll, el navegador cancel·la el toc: la línia torna on era
// (si no, saltaria a la posició del dit cada vegada que passes per sobre del comparador).
(function () {
  var rang = null, v0 = null;
  document.addEventListener('pointerdown', function (e) {
    rang = e.pointerType === 'touch' && e.target.closest && e.target.closest('.comparador input[type=range]');
    v0 = rang ? rang.value : null;
  }, true);
  document.addEventListener('pointercancel', function (e) {
    if (rang && e.target === rang && v0 !== null && rang.value !== v0) { rang.value = v0; rang.dispatchEvent(new Event('input', { bubbles: true })); }
    rang = null; v0 = null;
  }, true);
})();

// La barra enganxada «En aquesta pàgina» (.salt-font) marca la secció on ets també després
// d'un salt (enllaç #secció, càrrega amb #, botó de la barra). L'observador de més amunt només marca una secció quan
// el seu títol travessa la franja del mig de la pantalla, i amb un salt no la travessa mai: la barra es quedava
// marcant una secció d'abans. Aquí, en desplaçar-se: l'última secció visible amb el títol a la meitat de dalt
// (o l'última de totes si s'ha arribat al final de la pàgina).
(function () {
  var fila = document.querySelector('.salt-font .fila'); if (!fila) { return; }
  var enllacos = [].slice.call(document.querySelectorAll('.salt-font .fila a[href*="#"], header nav .seccions a[href*="#"]'));
  var ids = [].map.call(fila.querySelectorAll('a[href*="#"]'), function (a) { return a.hash.slice(1); });
  var pendent = false, ultima = null;
  function marca() {
    pendent = false;
    var cur = null, primer = null, darrer = null, salt = null, lim = window.innerHeight * 0.45;
    var dalt = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    var final = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    ids.forEach(function (id) {
      var el = document.getElementById(id); if (!el || !el.getClientRects().length) { return; }
      primer = primer || id; darrer = id;
      var y = el.getBoundingClientRect().top;
      if (y < lim) { cur = id; }
      if (Math.abs(y - dalt) < 8) { salt = id; }   // s'hi acaba de saltar: és aquesta, encara que la següent també es vegi
    });
    cur = salt || (final ? darrer : cur || primer); if (!cur) { return; }
    // La fila es mou quan canvia la secció, encara que l'altre observador ja hagi marcat l'enllaç: si no, en tornar a dalt
    // la de la capçalera es quedava desplaçada i la primera secció no es veia
    var canvia = cur !== ultima; ultima = cur;
    enllacos.forEach(function (a) {
      var si = a.hash === '#' + cur, posat = a.getAttribute('aria-current') === 'location';
      if (si && (canvia || !posat)) {
        if (!posat) { a.setAttribute('aria-current', 'location'); }
        // Només es desplaça la fila si l'enllaç no s'hi veu sencer (si no, a la capçalera amagava «En aquesta pàgina:» tallat a l'esquerra)
        var f = a.parentNode; if (f && f.scrollWidth > f.clientWidth) {
          var rf = f.getBoundingClientRect(), ra = a.getBoundingClientRect();
          if (ra.left < rf.left || ra.right > rf.right) { f.scrollTo({ left: Math.max(0, f.scrollLeft + ra.left - rf.left - 16), behavior: 'smooth' }); }
        }
      } else if (!si && a.hasAttribute('aria-current')) { a.removeAttribute('aria-current'); }
    });
  }
  window.addEventListener('scroll', function () { if (!pendent) { pendent = true; setTimeout(marca, 160); } }, { passive: true });
})();
// Barra de pestanyes d'eines al mòbil: marca quan és a l'inici o al final (o quan hi cap tota) per amagar les ombres de «llisca» (estil.css)
(function () {
  [].forEach.call(document.querySelectorAll('.pest-barra:not(.dins)'), function (b) {
    var mira = function () { b.classList.toggle('pb-final', b.scrollLeft + b.clientWidth >= b.scrollWidth - 4); b.classList.toggle('pb-inici', b.scrollLeft <= 4); };
    // La primera mirada quan ja hi ha mides (ResizeObserver, també als canvis d'amplada): llegir-les mentre la pàgina es
    // carrega forçava a calcular l'estil de tota la pàgina (~140 ms al mòbil lent)
    b.addEventListener('scroll', mira, { passive: true });
    if (window.ResizeObserver) { new ResizeObserver(mira).observe(b); } else { window.addEventListener('resize', mira); mira(); }
  });
})();
// QA mòbil: textos llargs plegats a «A la muntanya», les fitxes de cims/estacions/rutes i «Les meves sortides».
// Al mòbil, els paràgrafs explicatius de més de 3 línies en mostren 2 i, a sota, un plec «Més detalls» (el mateix
// estil que la resta de plecs) els obre sencers. No s'amaga ni es treu cap text; els avisos de seguretat no es pleguen.
// A l'ordinador no canvia res.
(function () {
  if (!/(muntanya|sortida)\.html$|\/(cims|estacions|refugis|rutes)\/[^/]+\.html$/.test(location.pathname)) { return; }
  var SEL = '.intro-clima, p.peu, figcaption.peu, .m-explica';
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var MES = { ca: 'Més detalls', es: 'Más detalles', en: 'More details' }[lang] || 'Més detalls';
  // Avisos i límits que s'han de llegir sencers (no substitueix el butlletí, el satèl·lit no distingeix la neu artificial…)
  var AVIS = /no substitueix|no sustituye|does not replace|no distingeix|no distingue|cannot tell|orientatiu|orientativ|for guidance|una allau pot venir|un alud puede venir|an avalanche can come|fora de les zones del butlletí|fuera de las zonas del boletín|outside the ICGC bulletin/i;
  var arrel = document.documentElement;
  function llarg(el) { var lh = parseFloat(getComputedStyle(el).lineHeight) || 22; return el.scrollHeight > lh * 3.6; }
  // Es fa en tres passades (filtra; treu el tall i mesura tot de cop; aplica): mesurar element per element obligava
  // a recalcular la pàgina sencera per cada paràgraf (al mòbil lent, cada canvi de la fitxa es notava)
  function candidat(el) {
    if (el.closest('details, .ajuda, [hidden], .fa-full, .leaflet-container, .carregant, footer') || el.classList.contains('carregant')) { return false; }
    if (!el._pl && AVIS.test(el.textContent)) { return false; }
    // Targeta del veredicte amb dues explicacions: la primera és la frase clau (p. ex. on es calcen els esquís), sencera
    if (!el._pl && el.matches('.m-veredicte .m-explica') && el.nextElementSibling && el.nextElementSibling.matches('.m-explica')) { return false; }
    // Si a sota (o després de l'avís) la pàgina ja té el seu plec «Més detalls», no se n'hi afegeix un altre: dos de seguits confonen
    if (!el._pl) { var s1 = el.nextElementSibling, s2 = s1 && s1.nextElementSibling; if ([s1, s2].some(function (x) { return x && x.matches('details.plec:not(.pl-mes)'); })) { return false; } }
    // El text pot canviar (fitxa d'un altre lloc): es torna a mirar si cal el plec, si no és obert
    return !el._pl || !el._pl.open;
  }
  function aplica(el, cal) {
    if (!el._pl) {
      if (!cal) { return; }
      var d = document.createElement('details'); d.className = 'plec pl-mes';
      var s = document.createElement('summary'); s.textContent = MES; d.appendChild(s);
      el.parentNode.insertBefore(d, el.nextSibling);
      d.addEventListener('toggle', function () { el.classList.toggle('pl-tallat', !d.open); });
      el._pl = d; el.classList.add('pl-tallat');
      return;
    }
    el.classList.add('pl-tallat'); el._pl.hidden = !cal;   // si ara és curt, el plec sobra
  }
  var pendent = null;
  function totes() {
    pendent = null; if (!arrel.classList.contains('app-mobil')) { return; }
    var els = [].filter.call(document.querySelectorAll(SEL), candidat);
    els.forEach(function (el) { if (el._pl) { el.classList.remove('pl-tallat'); } });
    var cal = els.map(llarg);
    els.forEach(function (el, i) { aplica(el, cal[i]); });
  }
  function aviat() { if (!pendent) { pendent = setTimeout(totes, 250); } }
  function inicia() {
    totes();
    if ('MutationObserver' in window) { new MutationObserver(aviat).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden'] }); }
    window.addEventListener('resize', aviat);
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', function () { setTimeout(inicia, 0); }); } else { setTimeout(inicia, 0); }
})();

// Llistes llargues de cims, estacions i rutes al mòbil (A la muntanya i les fitxes): se'n veuen les primeres
// (4 files de dues o 6 rutes) i, a sota, «Mostra'ls tots (N)». Menys scroll i menys feina per pintar.
// A l'ordinador no canvia res.
(function () {
  if (!/(muntanya)\.html$|\/(cims|estacions|refugis|rutes)\/[^/]+\.html$/.test(location.pathname)) { return; }
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var TOTS = { ca: 'Mostra\'ls tots', es: 'Mostrarlos todos', en: 'Show all' }[lang] || 'Mostra\'ls tots';
  var arrel = document.documentElement;
  function obre(l) { l.classList.remove('ll-plegada'); if (l._mes) { l._mes.hidden = true; } }
  function plega() {
    if (!arrel.classList.contains('app-mobil')) { return; }
    [].forEach.call(document.querySelectorAll('.ll-altres'), function (l) {
      if (l._mes) { return; }
      var n = l.children.length, lim = l.classList.contains('ll-rutes') ? 6 : 8;
      if (n <= lim + 4) { return; }
          [].forEach.call(l.children, function (a, i) { if (i >= lim) { a.classList.add('ll-resta'); } });
      l.classList.add('ll-plegada');
      var p = document.createElement('p'); p.className = 'm-mes ll-mes';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'm-comparteix';
      b.setAttribute('aria-expanded', 'false');
      b.appendChild(document.createTextNode(TOTS)); b.appendChild(document.createTextNode(' (' + n + ')'));
      b.addEventListener('click', function () { obre(l); b.setAttribute('aria-expanded', 'true'); var a = l.querySelector('.ll-resta'); if (a) { a.focus({ preventScroll: true }); } });
      p.appendChild(b); l.parentNode.insertBefore(p, l.nextSibling); l._mes = p;
    });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', plega); } else { plega(); }
})();

// Detalls visuals del mòbil:
//  · el nom d'un cim de la silueta no queda mai sota la píndola «Sol als cims» (s'amaga el que hi xoca);
//  · al peu, cap «·» solt a començament o a final de línia (s'amaga el separador que queda al tall).
(function () {
  function xoca(a, b, m) { return a.left < b.right + m && a.right > b.left - m && a.top < b.bottom + m && a.bottom > b.top - m; }
  function noms() {
    var sol = document.querySelector('header .sol-cims');
    var et = document.querySelectorAll('header .cims-sk span');
    if (!et.length) { return; }
    var r = sol && sol.offsetWidth ? sol.getBoundingClientRect() : null;
    // Mòbil (també en horitzontal): tampoc sobre els enllaços «En aquesta pàgina» (el nom d'un cim trepitjava «Observació en directe»)
    var enl = document.documentElement.classList.contains('app-mobil') ? [].map.call(document.querySelectorAll('header .seccions a, header .seccions .et-seccions'), function (a) { return a.getBoundingClientRect(); }) : [];
    // Primer totes les lectures i després els canvis (la classe només toca visibility: no mou res); llegir després de
    // cada canvi recalculava l'estil de tota la pàgina un cop per cim
    var tapa = [].map.call(et, function (s) { var rs = s.getBoundingClientRect(); return !!((r && xoca(rs, r, 4)) || enl.some(function (q) { return q.width && xoca(rs, q, 3); })); });
    [].forEach.call(et, function (s, i) { if (s.classList.contains('tapat-sol') !== tapa[i]) { s.classList.toggle('tapat-sol', tapa[i]); } });
  }
  function peu() {
    [].forEach.call(document.querySelectorAll('footer'), function (f) {
      if (!f._seps) {
        var w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT, null), ns = [], n;
        while ((n = w.nextNode())) { if (/\s·\s/.test(n.nodeValue) && !n.parentNode.closest('a, button, script')) { ns.push(n); } }
        ns.forEach(function (t) {
          var parts = t.nodeValue.split(/(\s·\s)/), fr = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (/^\s·\s$/.test(p)) { var s = document.createElement('span'); s.className = 'peu-sep'; s.textContent = ' · '; fr.appendChild(s); }
            else if (p) { fr.appendChild(document.createTextNode(p)); }
          });
          t.parentNode.replaceChild(fr, t);
        });
        f._seps = [].slice.call(f.querySelectorAll('.peu-sep'));
      }
      // Un separador és al tall de línia si el que té just abans o just després és en una altra línia.
      // Primer es llegeix tot i després es canvia (peu-sep-tall només toca visibility: no mou cap línia)
      var rang = function (node, ultim) { if (!node) { return null; } var g = document.createRange(); g.selectNodeContents(node); var rs = g.getClientRects(); return rs.length ? rs[ultim ? rs.length - 1 : 0] : null; };
      var talls = f._seps.map(function (s) {
        var r = s.getClientRects()[0]; if (!r) { return false; }
        var ra = rang(s.previousSibling, true), rb = rang(s.nextSibling, false);
        return !!((ra && Math.abs(ra.top - r.top) > 4) || (rb && Math.abs(rb.top - r.top) > 4));
      });
      f._seps.forEach(function (s, i) { if (s.classList.contains('peu-sep-tall') !== talls[i]) { s.classList.toggle('peu-sep-tall', talls[i]); } });
    });
  }
  var pend = false;
  function tot() { if (pend) { return; } pend = true; requestAnimationFrame(function () { pend = false; noms(); peu(); }); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', tot); } else { tot(); }
  window.addEventListener('load', tot);
  window.addEventListener('resize', tot);
  if (window.ResizeObserver) { var sol = document.querySelector('header .sol-cims'); if (sol) { new ResizeObserver(tot).observe(sol); } }
  setTimeout(tot, 1500);
  // El peu s'omple després (data de les dades, botons): es torna a mirar quan canvia
  if (window.MutationObserver) { [].forEach.call(document.querySelectorAll('footer'), function (f) { new MutationObserver(function (ms) { if (ms.some(function (m) { return !(m.target.classList && m.target.classList.contains('peu-sep')); })) { tot(); } }).observe(f, { childList: true, subtree: true, characterData: true }); }); }
})();

// Textos llargs plegats al mòbil (pàgines de dades i mètode): cada paràgraf explicatiu llarg es veu en 3 línies amb
// «Llegeix més» per desplegar-lo, i els paràgrafs que el segueixen queden amagats fins llavors. No es treu cap text
// (ni BETA ni cites): només es plega. A l'ordinador (sense html.app-mobil) el CSS no hi fa res.
(function () {
  if (!/\/(?:clima|laboratori|hidrologia|validacio|com-funciona|sobre|premsa|cronica)\.html$/.test(location.pathname)) { return; }
  var lg = (document.documentElement.lang || 'ca').slice(0, 2);
  var T = { ca: ['Llegeix més', 'Mostra\'n menys'], es: ['Leer más', 'Ver menos'], en: ['Read more', 'Show less'] }[lg] || ['Llegeix més', 'Mostra\'n menys'];
  var FORA = 'details, header, footer, figure, table, form, nav, .fa-full, .salt-fix, .barra-app, .cap-mini, .presenta';
  var fets = new WeakSet();
  function pla(p) { return p && p.tagName === 'P' && !p.querySelector('button, input, select, textarea, canvas, svg') && !p.classList.contains('carregant') && !p.classList.contains('g-fonts') && !p.classList.contains('cr-records') && !p.closest(FORA); }   // les fonts i el «Destacat» de la crònica es veuen sempre
  function plega(p) {
    fets.add(p);
    var seg = [], s = p.nextElementSibling;
    while ((pla(s) || (s && /^(UL|OL)$/.test(s.tagName) && /:\s*$/.test(p.textContent) && !s.querySelector('button, input, select') && !s.closest(FORA))) && !s.classList.contains('plega-p')) { seg.push(s); fets.add(s); s = s.nextElementSibling; }
    var b = document.createElement('button'); b.type = 'button'; b.className = 'plega-boto'; b.setAttribute('aria-expanded', 'false'); b.textContent = T[0];
    p.classList.add('plega-p'); seg.forEach(function (x) { x.classList.add('plega-seg'); });
    (seg.length ? seg[seg.length - 1] : p).after(b);
    b.addEventListener('click', function () {
      var obre = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(obre)); b.textContent = obre ? T[1] : T[0];
      p.classList.toggle('plega-obert', obre); seg.forEach(function (x) { x.classList.toggle('plega-obert', obre); });
      if (!obre) { var r = p.getBoundingClientRect(); if (r.top < 0) { window.scrollBy(0, r.top - 90); } }
    });
  }
  function mira() {
    if (!document.documentElement.classList.contains('app-mobil')) { return; }
    // Primer es mesura tot i després es plega: mesurar i plegar alternats obligava a recalcular la pàgina a cada paràgraf
    var llargs = [].filter.call(document.querySelectorAll('main:not(.cos-pagina) p, .bloc-main p, .dades p'), function (p) {
      if (fets.has(p) || !pla(p) || !p.offsetHeight || p.classList.contains('glossari-index')) { return false; }
      var lh = parseFloat(getComputedStyle(p).lineHeight) || 24;
      return p.offsetHeight > lh * 5.2;
    });
    llargs.forEach(function (p) { if (!fets.has(p) && !p.classList.contains('plega-seg')) { plega(p); } });
  }
  function inici() { mira(); setTimeout(mira, 2500); window.addEventListener('load', function () { setTimeout(mira, 600); }); window.addEventListener('resize', function () { clearTimeout(mira.t); mira.t = setTimeout(mira, 400); }); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Mapes: tocar l'atribució plegada (una línia amb punts suspensius, estil.css) la desplega o la torna a plegar
document.addEventListener('click', function (e) {
  if (!e.target.closest) { return; }
  var a = e.target.closest('.leaflet-control-attribution');
  if (!a || (!document.documentElement.classList.contains('app-mobil') && (a.matches(':hover') && matchMedia('(hover: hover)').matches))) { return; }
  // Plegada, el primer toc només la desplega (encara que caigui sobre un enllaç); desplegada, els enllaços funcionen
  if (!a.classList.contains('attr-oberta')) { e.preventDefault(); a.classList.add('attr-oberta'); return; }
  if (!e.target.closest('a')) { a.classList.remove('attr-oberta'); }
}, true);   // en captura: Leaflet atura la propagació dels clics dins dels controls

// Accessibilitat: enllaç «Salta al contingut» (el primer que troba el tabulador) a totes les pàgines; porta el focus
// al contingut principal sense haver de passar per tots els enllaços del menú
(function () {
  function posa() {
    var a = document.querySelector('.salta-contingut'), dest;
    if (a) {
      dest = document.getElementById((a.getAttribute('href') || '').replace(/^.*#/, ''));
    } else {
      var m = document.querySelector('main');
      dest = m && m.classList.contains('cos-pagina') ? [].filter.call(m.children, function (x) { return x.getClientRects().length && x.tagName !== 'SCRIPT'; })[0] : (m || document.querySelector('section.dades'));
      if (!dest) { return; }
      if (!dest.id) { dest.id = 'contingut'; }
      var lang = (document.documentElement.lang || 'ca').slice(0, 2);
      a = document.createElement('a');
      a.className = 'salta-contingut';
      a.textContent = ({ es: 'Saltar al contenido', en: 'Skip to content' })[lang] || 'Salta al contingut';
      a.setAttribute('translate', 'no');
      document.body.insertBefore(a, document.body.firstChild);
    }
    if (!dest) { return; }
    a.href = location.pathname + location.search + '#' + dest.id;   // amb <base href="../"> un «#id» sol aniria a una altra pàgina
    a.addEventListener('click', function (e) {
      e.preventDefault();
      if (!dest.hasAttribute('tabindex')) { dest.setAttribute('tabindex', '-1'); dest.style.outline = 'none'; }
      dest.scrollIntoView({ block: 'start' });
      dest.focus({ preventScroll: true });
    });
  }
  // Després del primer dibuix (busca el primer bloc visible: llegir-ho abans obligava a calcular tota la pàgina)
  function despres() { requestAnimationFrame(function () { setTimeout(posa, 0); }); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', despres); } else { despres(); }
})();

// Sense cobertura (a la muntanya): una franja avisa que es veuen les últimes dades desades i que
// el butlletí d'allaus i les webcams no es poden carregar. Desapareix sola quan torna la connexió.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2), p;
  var T = { ca: '<b>Sense connexió.</b> Veus les últimes dades desades en aquest mòbil. El butlletí d\'allaus i les webcams tornaran quan hi hagi cobertura.',
    es: '<b>Sin conexión.</b> Ves los últimos datos guardados en este móvil. El boletín de aludes y las webcams volverán cuando haya cobertura.',
    en: '<b>You\'re offline.</b> You\'re seeing the last data saved on this device. The avalanche bulletin and the webcams will come back when you have signal.' };
  function mostra(off) {
    if (!p && !off) { return; }
    if (!p) {
      var desti = document.querySelector('main.cos-pagina') || document.querySelector('header');
      if (!desti) { return; }
      p = document.createElement('p'); p.className = 'fora-linia'; p.setAttribute('role', 'status'); p.setAttribute('translate', 'no');
      p.innerHTML = '<span>' + (T[lang] || T.ca) + '</span>';
      if (desti.tagName === 'MAIN') { desti.insertBefore(p, desti.firstChild); } else { desti.parentNode.insertBefore(p, desti.nextSibling); }
    }
    p.hidden = !off;
  }
  function inici() { if (navigator.onLine === false) { mostra(true); } }
  window.addEventListener('offline', function () { mostra(true); });
  window.addEventListener('online', function () { mostra(false); });
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();

// Arrencada a l'instant (app al mòbil): el service worker serveix l'últim estat desat de seguida i ho torna a demanar en
// segon pla (sw.js, «Arrencada a l'instant»). Les dates que es veuen són les de les dades desades (marcaImatge diu «Última
// imatge clara · data» si no és d'avui). Si el servidor en té de noves: si encara no s'ha tocat res, es recarrega sola (ara
// primer la xarxa, perquè tot sigui de la mateixa publicació); si no, un botó. Si la comprovació triga, una píndola ho diu.
(function () {
  var sw = navigator.serviceWorker, html = document.documentElement;
  if (!sw) { return; }
  var lang = (html.lang || 'ca').slice(0, 2);
  var T = { ca: ['Comprovant si hi ha dades noves…', 'Dades al dia', 'Hi ha dades noves · Actualitza'],
    es: ['Comprobando si hay datos nuevos…', 'Datos al día', 'Hay datos nuevos · Actualiza'],
    en: ['Checking for new data…', 'Data up to date', 'New data available · Refresh'] }[lang] || null;
  if (!T) { return; }
  var app = function () { return html.classList.contains('app-mobil'); };
  var pill = null, tCompr = 0, tocat = false, inici = Date.now(), fet = false;
  ['touchstart', 'keydown', 'wheel'].forEach(function (ev) { window.addEventListener(ev, function () { tocat = true; }, { once: true, passive: true, capture: true }); });
  function posaPill(i, boto) {
    if (!app()) { return; }
    if (!pill) {
      var st = document.createElement('style');
      st.textContent = '.app-act{position:fixed;left:50%;bottom:calc(var(--ba-h,56px) + env(safe-area-inset-bottom) + 12px);z-index:1600;transform:translate(-50%,8px);opacity:0;' +
        'display:flex;align-items:center;gap:8px;max-width:calc(100vw - 32px);padding:8px 14px;border:0;border-radius:999px;font:inherit;font-size:var(--t-s,.8rem);font-weight:600;' +
        'line-height:1.2;white-space:nowrap;color:#0b2545;background:rgba(255,255,255,.94);box-shadow:0 4px 18px rgba(10,30,60,.18);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);' +
        'transition:opacity .25s,transform .25s;pointer-events:none}.app-act.veu{opacity:1;transform:translate(-50%,0)}.app-act.boto{pointer-events:auto;cursor:pointer;color:#fff;background:var(--neu,#1f6fb2)}' +
        '.app-act i{flex:none;width:12px;height:12px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:app-act-gira .8s linear infinite}' +
        '.app-act.boto i,.app-act.ok i{animation:none;border-color:currentColor;border-width:0;background:currentColor;width:8px;height:8px}' +
        '@keyframes app-act-gira{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.app-act,.app-act i{transition:none;animation:none}}' +
        '[data-tema="fosc"] .app-act:not(.boto){color:#e6eefa;background:rgba(20,36,62,.94)}@media(prefers-color-scheme:dark){:root:not([data-tema="clar"]) .app-act:not(.boto){color:#e6eefa;background:rgba(20,36,62,.94)}}' +
        'html.fa-obert .app-act{display:none}@media print{.app-act{display:none}}';
      document.head.appendChild(st);
      pill = document.createElement('button'); pill.type = 'button'; pill.className = 'app-act'; pill.setAttribute('translate', 'no');
      pill.setAttribute('role', 'status'); pill.setAttribute('aria-live', 'polite'); pill.tabIndex = -1;
      pill.addEventListener('click', function () { if (pill.classList.contains('boto')) { refresca(); } });
      document.body.appendChild(pill);
    }
    pill.innerHTML = '<i aria-hidden="true"></i><span></span>';
    pill.lastChild.textContent = T[i];
    pill.classList.toggle('boto', !!boto); pill.classList.toggle('ok', i === 1);
    pill.tabIndex = boto ? 0 : -1;
    requestAnimationFrame(function () { pill.classList.add('veu'); });
  }
  function treuPill() { if (pill && !pill.classList.contains('boto')) { pill.classList.remove('veu'); } }
  function refresca() {
    if (fet) { return; } fet = true;
    try {
      sessionStorage.setItem('app-fresc', String(Date.now()));
      // Si la portada d'entrada encara és oberta, després de recarregar torna a sortir (amb la xifra nova) i no es talla
      if (window.portadaOberta && window.portadaOberta()) { sessionStorage.setItem('portada-torna', '1'); }
    } catch (e) {}
    var c = sw.controller, anar = function () { location.reload(); };
    if (!c || !window.MessageChannel) { return anar(); }
    // El service worker ha de saber-ho abans que arribi la recàrrega (primer la xarxa durant 20 s)
    var ch = new MessageChannel(), t = setTimeout(anar, 300);
    ch.port1.onmessage = function () { clearTimeout(t); anar(); };
    c.postMessage({ tipus: 'fresc' }, [ch.port2]);
  }
  function rebut(m) {
    if (m.tipus === 'des-de-desat') {
      clearTimeout(tCompr);
      tCompr = setTimeout(function () { posaPill(0); }, 1200);
    } else if (m.tipus === 'al-dia') {
      clearTimeout(tCompr);
      if (pill && pill.classList.contains('veu') && !pill.classList.contains('boto')) { posaPill(1); setTimeout(treuPill, 1400); }
    } else if (m.tipus === 'sense-xarxa') {   // no s'ha pogut comprovar: es queden les desades (amb la seva data)
      clearTimeout(tCompr); treuPill();
    } else if (m.tipus === 'dades-noves') {
      clearTimeout(tCompr);
      var ant = 0; try { ant = +sessionStorage.getItem('app-fresc') || 0; } catch (e) {}
      // Recàrrega sola només al principi i sense haver tocat res (i no dues vegades seguides)
      if (!tocat && Date.now() - inici < 8000 && Date.now() - ant > 30000) { refresca(); } else { posaPill(2, true); }
    }
  }
  sw.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || typeof m.tipus !== 'string') { return; }
    if (document.prerendering) {   // pàgina pre-carregada (transicions): s'atén quan s'obre de debò
      document.addEventListener('prerenderingchange', function () { inici = Date.now(); rebut(m); }, { once: true });
    } else { rebut(m); }
  });
  if (sw.startMessages) { sw.startMessages(); }
  // Diu al service worker si aquesta és l'app al mòbil (barra de pestanyes) o no
  function diu() { if (sw.controller) { sw.controller.postMessage({ tipus: 'mode-app', si: app() }); } }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', diu); } else { diu(); }
  sw.addEventListener('controllerchange', diu);
})();

// iPhone/iPad: Safari no coneix l'extensió .gpx i, amb accept=".gpx,…", deixa tots els fitxers en gris (no se'n pot triar cap).
// A iOS es treu el filtre; si es tria un fitxer que no és GPX/KML, el lector ja diu que no el pot llegir.
(function () {
  var ua = navigator.userAgent;
  if (!(/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))) { return; }
  var treu = function () {
    [].forEach.call(document.querySelectorAll('input[type=file][accept*=".gpx"]'), function (i) { i.removeAttribute('accept'); });
  };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', treu); } else { treu(); }
})();

// «Sentinel-2» no es parteix mai pel guionet als títols (sortia «Sentinel-» i, a la línia de sota, un «2» tot sol):
// guionet que no talla (U+2011), sense afegir cap element (així no hereta estils dels <span> dels desplegables)
(function () {
  var fes = function () {
    [].forEach.call(document.querySelectorAll('h1, h2, h3, h4, summary'), function (h) {
      var tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT), n;
      while ((n = tw.nextNode())) { if (/Sentinel-[123]/.test(n.data)) { n.data = n.data.replace(/Sentinel-([123])/g, 'Sentinel\u2011$1'); } }
    });
  };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', fes); } else { fes(); }
})();

// ===== Accessibilitat (des. 14) =====
// 1) Cada gràfic (Chart.js) porta un text alternatiu per als lectors de pantalla amb les xifres que dibuixa:
//    el títol de la seva targeta i, per a cada sèrie visible, l'últim valor, el màxim i el mínim (amb la data o categoria).
//    Es refà cada cop que el gràfic canvia (zona, temporada, orientació...). Els textos fets a mà es conserven al davant.
// 2) Mapes Leaflet i MapLibre: nom del mapa (títol del bloc) i com es mou amb el teclat; les zones i camins que es poden
//    triar amb el teclat porten de nom el text de la seva etiqueta (p. ex. «Aran - Franja Nord · 62 % nevat») i s'obren amb Retorn.
// 3) «Reduir moviment»: els gràfics no s'animen i els desplaçaments suaus de pàgina passen a ser directes.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var loc = { ca: 'ca-ES', es: 'es-ES', en: 'en-GB' }[lang] || 'ca-ES';
  // Dos formatadors de data fets un sol cop (abans un de nou per a cada punt descrit: desenes de ms en cada gràfic)
  var FD = {};
  function dataFmt(llarg) { var k = llarg ? 1 : 0; return FD[k] || (FD[k] = new Intl.DateTimeFormat(loc, llarg ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })); }
  var T = {
    ca: { graf: 'Gràfic', ult: 'últim valor', max: 'màxim', min: 'mínim', mes: 'i {0} sèries més', sense: 'sense dades', senseCota: 'sense cota', serie: 'Sèrie',
      mapa: 'Mapa', tecles: 'Amb el teclat: fletxes per moure’l, + i − per apropar-lo o allunyar-lo.' },
    es: { graf: 'Gráfico', ult: 'último valor', max: 'máximo', min: 'mínimo', mes: 'y {0} series más', sense: 'sin datos', senseCota: 'sin cota', serie: 'Serie',
      mapa: 'Mapa', tecles: 'Con el teclado: flechas para moverlo, + y − para acercarlo o alejarlo.' },
    en: { graf: 'Chart', ult: 'latest value', max: 'highest', min: 'lowest', mes: 'and {0} more series', sense: 'no data', senseCota: 'no snow line', serie: 'Series',
      mapa: 'Map', tecles: 'With the keyboard: arrow keys to pan, + and − to zoom.' }
  }[lang] || null;
  if (!T) { return; }
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function net(s) { return String(s == null ? '' : s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
  // Noms de sèries i eixos: al codi són en català; a es/ i en/ es passen pel traductor (el mateix que fa servir el canvas)
  function trd(s) { return lang !== 'ca' && window.tradueix && s ? window.tradueix(s) : s; }
  // Títol visible més proper que hi ha abans de l'element dins dels seus contenidors
  function titolDe(el) {
    var x = el.parentElement;
    for (var i = 0; x && i < 6 && x !== document.body; i++, x = x.parentElement) {
      var hs = x.querySelectorAll('h2, h3, h4, figcaption, .m-h3, summary'), millor = null;
      for (var j = 0; j < hs.length; j++) {
        // Un «Més detalls» (summary) o un títol de dins d'un plec només val si el plec conté l'element (abans el mapa
        // de «Tria un lloc» es deia «Mapa: Més detalls»); un peu de figura, només el de la mateixa figura
        var dt = hs[j].closest('details'), fg = hs[j].tagName === 'FIGCAPTION' ? hs[j].parentElement : null;
        if ((dt && !dt.contains(el)) || (fg && !fg.contains(el))) { continue; }
        if (hs[j].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) { millor = hs[j]; }
      }
      if (millor) {
        var c = millor.cloneNode(true);
        [].forEach.call(c.querySelectorAll('button, .beta, .confianca, .nomes-vista, svg'), function (b) { b.remove(); });
        var t = net(c.textContent); if (t) { return t; }
      }
    }
    return '';
  }
  function num(v) { var d = Math.abs(v) < 10 ? 1 : 0, r = +Number(v).toFixed(d) || 0; return r.toLocaleString(loc, { maximumFractionDigits: d }); }

  // ---- 1) Gràfics
  function etiqueta(ch) {
    try {
      var c = ch.canvas; if (!c || !ch.data) { return; }
      if (c.getAttribute('aria-hidden') === 'true') { return; }
      if (!c.hasAttribute('data-a11y-base')) { c.setAttribute('data-a11y-base', c.getAttribute('aria-label') || ''); }
      // Si el nom era el títol de la targeta (comu.js, més amunt), es torna a llegir: hi ha títols que canvien amb la zona
      var base = c.getAttribute('data-a11y-base'), h = c.closest('.grafic') && c.closest('.grafic').querySelector('h3, h4');
      if (!base || (h && net(h.textContent) === net(base))) { base = titolDe(c); }
      var parts = [], resta = 0;
      var tipus = ch.config.type, cercle = /^(pie|doughnut|polarArea)$/.test(tipus);
      if (cercle) {
        var ds0 = ch.data.datasets[0] || { data: [] }, ls = ch.data.labels || [];
        ds0.data.forEach(function (v, k) { if (typeof v === 'number' && isFinite(v) && ch.getDataVisibility(k)) { parts.push(trd(net(ls[k])) + ': ' + num(v)); } });
      } else {
        // Se'n descriuen 6: primer les línies i barres de debò i després les vores de les franges (sense traç), que
        // abans deixaven fora la temporada actual. nomA11y: nom de la vora quan el de la llegenda és el de la franja
        var vora = function (ds) { return ds.borderWidth === 0 && (ds.type || tipus) === 'line'; }, tria = [];
        [false, true].forEach(function (v) { ch.data.datasets.forEach(function (ds, i) { if (ch.isDatasetVisible(i) && vora(ds) === v && tria.length < 6) { tria.push(i); } }); });
        ch.data.datasets.forEach(function (ds, i) {
          if (!ch.isDatasetVisible(i)) { return; }
          var nom = trd(net(ds.nomA11y || (Array.isArray(ds.label) ? ds.label.join(' ') : ds.label)));
          if (!nom) { if (ch.data.datasets.length > 1 && (ds.borderWidth === 0 || ds.pointRadius === 0 && ds.fill)) { return; } nom = T.serie + (ch.data.datasets.length > 1 ? ' ' + (i + 1) : ''); }
          var meta = ch.getDatasetMeta(i), iS = meta.iScale, vS = meta.vScale, pp = meta._parsed || [];
          if (!iS || !vS) { return; }
          var ult = null, mx = null, mn = null, ultSense = false;
          // Una línia suavitzada porta el valor mesurat a «real» (cota de neu de la portada): es llegeix aquest, el de les targetes
          var val = function (p) { var c = ds.data[pp.indexOf(p)]; return c && typeof c.real === 'number' ? c.real : p[vS.axis]; };
          for (var k = 0; k < pp.length; k++) {
            var p = pp[k], v = p && p[vS.axis];
            if (typeof v !== 'number' || !isFinite(v)) { continue; }
            var cru = ds.data[k];
            if (!ult || p[iS.axis] >= ult[iS.axis]) { ult = p; ultSense = !!(cru && cru.sense); }
            if (cru && cru.sense) { continue; }   // posat al sostre del gràfic: no és cap valor
            if (cru && typeof cru.real === 'number') { v = cru.real; }
            if (!mx || v > val(mx)) { mx = p; }
            if (!mn || v < val(mn)) { mn = p; }
          }
          if (tria.indexOf(i) < 0) { resta++; return; }
          var unitat = '', to = ch.options.scales && ch.options.scales[vS.id] && ch.options.scales[vS.id].title;
          if (to && to.display && to.text) { unitat = trd(net(Array.isArray(to.text) ? to.text.join(' ') : to.text)); unitat = nom.indexOf(unitat) >= 0 ? '' : ' (' + unitat + ')'; }
          var temps = /^time/.test(iS.type), llarg = temps && iS.max - iS.min > 400 * 864e5;
          if (!ult) { parts.push(nom + unitat + ': ' + T.sense); return; }
          var on = function (p) {
            var x = p[iS.axis], t;
            // Dates: dia i mes (l'any només si l'eix passa d'un any: les corbes d'altres temporades es dibuixen sobre l'any d'ara)
            if (temps) { return dataFmt(llarg).format(new Date(x)); }
            // Eix lineal en dies (crònica): el punt porta la data a part ({x: 38, d: '2026-12-15'}); si no, sortia «(38)»
            var raw = ds.data[pp.indexOf(p)];
            if (raw && typeof raw.d === 'string' && /^\d{4}-\d\d-\d\d/.test(raw.d)) { return dataFmt(false).format(new Date(raw.d + 'T12:00:00')); }
            try { t = iS.getLabelForValue(x); } catch (e) { t = null; }
            if ((t == null || t === '' || /^\d{11,}$/.test(String(t))) && x > 1e11) { t = dataFmt(true).format(new Date(x)); }
            if (Math.round(x) === x && x >= 1900 && x <= 2100 && /^\d[.,]\d{3}$/.test(String(t))) { t = String(x); }   // un any no és «2.025»
            return net(Array.isArray(t) ? t.join(' ') : t);
          };
          if (mx && mn && val(mx) === val(mn)) { parts.push(nom + unitat + ': ' + num(val(mx))); return; }   // una línia de referència fixa
          var txt = nom + unitat + ': ' + T.ult + ' ' + (ultSense ? T.senseCota : num(val(ult))) + ' (' + on(ult) + ')';
          if (pp.length > 2 && mx && mx !== mn) { txt += ', ' + T.max + ' ' + num(val(mx)) + ' (' + on(mx) + '), ' + T.min + ' ' + num(val(mn)) + ' (' + on(mn) + ')'; }
          parts.push(txt);
        });
        if (resta) { parts.push(T.mes.replace('{0}', resta)); }
      }
      var text = (base ? T.graf + ': ' + base.replace(/[.\s]+$/, '') + '. ' : T.graf + '. ') + parts.join('; ') + (parts.length ? '.' : '');
      c.setAttribute('role', 'img');
      if (c.getAttribute('aria-label') !== text) { c.setAttribute('aria-label', text); }
    } catch (e) { /* mai trenca el gràfic */ }
  }
  var PLUGIN = { id: 'textAlternatiu', afterUpdate: function (ch) { clearTimeout(ch.$a11y); ch.$a11y = setTimeout(function () { etiqueta(ch); }, 120); } };
  var fet = false;
  function registra() {
    if (fet || typeof Chart === 'undefined' || !Chart.register || !Chart.registry) { return fet; }
    fet = true;
    if (reduit && Chart.defaults) { Chart.defaults.animation = false; }
    Chart.register(PLUGIN);
    var inst = Chart.instances || {};
    Object.keys(inst).forEach(function (k) { etiqueta(inst[k]); });
    return true;
  }
  if (!registra()) {
    var n = 0, iv = setInterval(function () { if (registra() || ++n > 60) { clearInterval(iv); } }, 250);
    document.addEventListener('DOMContentLoaded', registra);
    window.addEventListener('load', registra);
  }

  // ---- 2) Mapes
  function nomMapa(el) {
    if (el.hasAttribute('data-a11y-mapa')) { return; }
    el.setAttribute('data-a11y-mapa', '');
    var t = el.getAttribute('aria-label') || titolDe(el);
    if (!el.getAttribute('role')) { el.setAttribute('role', 'region'); }
    el.setAttribute('aria-label', (t ? T.mapa + ': ' + t.replace(/[.\s]+$/, '') + (/[?!]$/.test(t.trim()) ? ' ' : '. ') : T.mapa + '. ') + T.tecles);
  }
  function revisaMapes() {
    [].forEach.call(document.querySelectorAll('.leaflet-container[tabindex]:not([data-a11y-mapa])'), nomMapa);
    [].forEach.call(document.querySelectorAll('.maplibregl-canvas:not([data-a11y-mapa])'), function (c) {
      var m = c.closest('.maplibregl-map'); c.removeAttribute('aria-label');
      var t = m ? (m.getAttribute('aria-label') || titolDe(m)) : '';
      c.setAttribute('data-a11y-mapa', '');
      c.setAttribute('aria-label', (t ? T.mapa + ': ' + t.replace(/[.\s]+$/, '') + (/[?!]$/.test(t.trim()) ? ' ' : '. ') : T.mapa + '. ') + T.tecles);
    });
  }
  var mo = new MutationObserver(function () { clearTimeout(mo.t); mo.t = setTimeout(revisaMapes, 300); });
  function iniciMapes() { revisaMapes(); mo.observe(document.body, { childList: true, subtree: true }); }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', iniciMapes); } else { iniciMapes(); }
  // Zones i camins amb etiqueta: en rebre el focus (Leaflet hi obre l'etiqueta), el seu text en fa de nom
  document.addEventListener('focusin', function (e) {
    var p = e.target;
    if (!p || !p.classList || !p.classList.contains('leaflet-interactive') || p.tagName.toLowerCase() !== 'path') { return; }
    var id = p.getAttribute('aria-describedby'), tt = id && document.getElementById(id);
    var t = '';
    if (tt) { var cl = tt.cloneNode(true); [].forEach.call(cl.querySelectorAll('br'), function (b) { b.replaceWith(' · '); }); t = net(cl.textContent); }
    if (t) { p.setAttribute('aria-label', t); }
    if (!p.getAttribute('role')) { p.setAttribute('role', 'button'); }
  });
  document.addEventListener('keydown', function (e) {
    var p = e.target;
    if ((e.key !== 'Enter' && e.key !== ' ') || !p || !p.classList || !p.classList.contains('leaflet-interactive') || p.tagName.toLowerCase() !== 'path') { return; }
    e.preventDefault();
    var r = p.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    // El punt de dins la zona més proper al centre (les zones còncaves no sempre tenen el centre a dins)
    var svg = p.ownerSVGElement, pt = svg && svg.createSVGPoint && svg.createSVGPoint(), m = p.getScreenCTM && p.getScreenCTM();
    if (pt && m && p.isPointInFill) {
      var inv = m.inverse(), prova = function (cx, cy) { pt.x = cx; pt.y = cy; var q = pt.matrixTransform(inv); return p.isPointInFill(q); };
      if (!prova(x, y)) {
        outer: for (var s = 1; s <= 6; s++) { for (var a = 0; a < 16; a++) {
          var cx = x + Math.cos(a / 16 * 2 * Math.PI) * r.width * s / 14, cy = y + Math.sin(a / 16 * 2 * Math.PI) * r.height * s / 14;
          if (prova(cx, cy)) { x = cx; y = cy; break outer; }
        } }
      }
    }
    p.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y, view: window }));
  });

  // ---- 3) Reduir moviment: cap desplaçament suau
  if (reduit) {
    var treu = function (o) { if (o && typeof o === 'object' && o.behavior === 'smooth') { o = Object.assign({}, o, { behavior: 'auto' }); } return o; };
    ['scrollTo', 'scrollBy'].forEach(function (f) {
      var w = window[f]; if (w) { window[f] = function (a, b) { return typeof a === 'object' ? w.call(window, treu(a)) : w.call(window, a, b); }; }
      var pe = Element.prototype[f]; if (pe) { Element.prototype[f] = function (a, b) { return typeof a === 'object' ? pe.call(this, treu(a)) : pe.call(this, a, b); }; }
    });
    var siv = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (a) { return siv.call(this, typeof a === 'object' ? treu(a) : a); };
  }
})();

// App al mòbil: vibració suau, lliscar entre cims i setmanes, el racó a la portada d'entrada i l'últim estat sencer
// sense connexió (app.js). Només es baixa quan hi ha la barra de pestanyes (html.app-mobil): a l'ordinador, res.
(function () {
  var fet = false;
  function mira() {
    if (fet || !document.documentElement.classList.contains('app-mobil')) { return; }
    fet = true;
    var s = document.createElement('script'); s.src = 'app.js?v=12'; s.async = true;
    document.head.appendChild(s);
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', mira); } else { mira(); }
  window.addEventListener('resize', mira);
})();

// ===== Fonts externes lentes o caigudes: mai un «Carregant…» per sempre ni una caixa buida sense explicació =====
// 1) Les crides GET a fonts externes (Open-Meteo, XEMA, BPA…) que no porten límit propi es tallen als 20 s: així
//    cada bloc passa al seu missatge d'error en lloc de quedar-se esperant. Les del mateix web no es toquen.
// 2) Cada avís d'error (.carregant.error) porta un botó «Torna-ho a provar».
// 3) Els mapes Leaflet sense mapa de fons (servidor de teselles caigut o lent) ho diuen amb una píndola i un botó.
// 4) Les webcams brillen (esquelet) mentre la imatge arriba.
(function () {
  var lang = (document.documentElement.lang || 'ca').slice(0, 2);
  var TX = {
    ca: { prova: 'Torna-ho a provar', fonsKo: 'El mapa de fons no s\'ha pogut carregar.', fonsLent: 'El mapa de fons tarda a carregar.', neuKo: 'La capa de neu no s\'ha pogut carregar.' },
    es: { prova: 'Vuelve a probar', fonsKo: 'El mapa de fondo no se ha podido cargar.', fonsLent: 'El mapa de fondo tarda en cargar.', neuKo: 'La capa de nieve no se ha podido cargar.' },
    en: { prova: 'Try again', fonsKo: 'The base map could not be loaded.', fonsLent: 'The base map is taking long to load.', neuKo: 'The snow layer could not be loaded.' }
  }[lang] || null;
  if (!TX) { TX = { prova: 'Torna-ho a provar', fonsKo: 'El mapa de fons no s\'ha pogut carregar.', fonsLent: 'El mapa de fons tarda a carregar.', neuKo: 'La capa de neu no s\'ha pogut carregar.' }; }

  // 1) Límit de temps a les crides externes
  if (window.fetch && window.AbortController && !window.fetch.ambLimit) {
    var orig = window.fetch;
    var amb = function (input, init) {
      try {
        if (typeof input === 'string' || input instanceof URL) {
          var u = new URL(String(input), location.href), m = String((init && init.method) || 'GET').toUpperCase();
          var propia = u.origin === location.origin;   // de les nostres, només les dades: sense resposta, la portada es quedava en gris sense dir res
          if ((!propia || /\.json$/.test(u.pathname)) && /^https?:$/.test(u.protocol) && m === 'GET' && !(init && init.signal)) {
            var c = new AbortController(), t = setTimeout(function () { c.abort(); }, propia ? 30000 : 20000);
            var i2 = {}; if (init) { for (var k in init) { i2[k] = init[k]; } }
            i2.signal = c.signal;
            return orig.call(window, input, i2).then(function (r) { clearTimeout(t); return r; }, function (e) { clearTimeout(t); throw e; });
          }
        }
      } catch (e) { /* si alguna cosa falla, la crida original */ }
      return orig.apply(window, arguments);
    };
    amb.ambLimit = true;
    window.fetch = amb;
  }

  function boto(text, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'reintenta'; b.textContent = text;
    b.setAttribute('translate', 'no');
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); fn(); });
    return b;
  }

  // 2) Botó «Torna-ho a provar» a cada avís d'error
  function ambBoto(el) {
    if (!el || el.querySelector('.reintenta') || el.closest('.no-reintent')) { return; }
    el.appendChild(document.createTextNode(' '));
    el.appendChild(boto(TX.prova, function () { location.reload(); }));
  }
  function busca(n) {
    if (n.nodeType !== 1) { return; }
    if (n.matches('.carregant.error')) { ambBoto(n); }
    else if (n.firstElementChild) { [].forEach.call(n.querySelectorAll('.carregant.error'), ambBoto); }
  }

  // 3) Mapa de fons de Leaflet que no arriba. Les fotos pròpies (fonsRegions i foto-neta.js) surten del mateix web i no compten:
  // amb l'ortofoto de l'ICGC caiguda, sí que arribaven, i ningú no avisava que Catalunya era sense fons
  var PROPIA = /\/(fons-regions|foto-neta)\//, TESEL = 'img.leaflet-tile:not([src*="/fons-regions/"]):not([src*="/foto-neta/"])';
  var errs = new WeakMap();
  function pindola(cont, text) {
    var p = cont.querySelector(':scope > .fons-ko');
    if (!p) {
      p = document.createElement('div'); p.className = 'fons-ko'; p.setAttribute('role', 'status');
      var s = document.createElement('span'); p.appendChild(s);
      p.appendChild(boto(TX.prova, function () { reprova(cont); }));
      ['pointerdown', 'mousedown', 'touchstart', 'dblclick', 'click', 'wheel'].forEach(function (ev) { p.addEventListener(ev, function (e) { e.stopPropagation(); }, { passive: true }); });
      cont.appendChild(p);
    }
    p.firstChild.textContent = text;
  }
  function reprova(cont) {
    errs.set(cont, 0);
    var p = cont.querySelector(':scope > .fons-ko'); if (p) { p.remove(); if (p.neu) { p.neu(); } }
    [].forEach.call(cont.querySelectorAll(TESEL + ':not(.leaflet-tile-loaded)'), function (im) { var s = im.src; im.removeAttribute('src'); im.src = s; });
  }
  document.addEventListener('error', function (e) {
    var im = e.target;
    if (!im || im.tagName !== 'IMG') { return; }
    if (im.classList.contains('leaflet-tile')) {
      if (PROPIA.test(im.src)) { return; }
      var cont = im.closest('.leaflet-container'); if (!cont) { return; }
      var n = (errs.get(cont) || 0) + 1; errs.set(cont, n);
      if (n >= 4 && !cont.querySelector(TESEL + '.leaflet-tile-loaded')) { pindola(cont, TX.fonsKo); }
    }
  }, true);
  document.addEventListener('load', function (e) {
    var im = e.target;
    if (!im || im.tagName !== 'IMG') { return; }
    if (im.classList.contains('leaflet-tile')) {
      if (PROPIA.test(im.src)) { return; }
      var cont = im.closest('.leaflet-container'), p = cont && cont.querySelector(':scope > .fons-ko');
      if (p) { if (p.neu) { p.firstChild.textContent = TX.neuKo; } else { p.remove(); } errs.set(cont, 0); }
    } else if (im.parentNode && im.parentNode.classList && (im.parentNode.classList.contains('webcam') || im.parentNode.classList.contains('n3-cam-img'))) {
      im.classList.add('ok');   // 4) fi de l'esquelet de la webcam
    }
  }, true);
  // La capa de neu que no arriba (capaNeu): el mateix avís, amb la seva manera de tornar-ho a provar
  document.addEventListener('neu-falla', function (e) { pindola(e.target, TX.neuKo); e.target.querySelector(':scope > .fons-ko').neu = e.detail; });
  document.addEventListener('neu-arriba', function (e) { var p = e.target.querySelector(':scope > .fons-ko'); if (p && p.neu) { p.remove(); } });
  // Teselles que no responen (ni error ni imatge): després de ~16 s sense cap tesel·la, ho diem
  var lents = new WeakMap(), voltes = 0;
  var rellotge = setInterval(function () {
    if (document.hidden) { return; }
    if (++voltes > 45) { clearInterval(rellotge); return; }   // 3 minuts: prou
    [].forEach.call(document.querySelectorAll('.leaflet-container'), function (cont) {
      var pend = cont.querySelector(TESEL + ':not(.leaflet-tile-loaded)'), fet = cont.querySelector(TESEL + '.leaflet-tile-loaded');
      if (fet || !pend) { lents.set(cont, 0); return; }
      var n = (lents.get(cont) || 0) + 1; lents.set(cont, n);
      if (n >= 4 && !cont.querySelector(':scope > .fons-ko')) { pindola(cont, TX.fonsLent); }
    });
  }, 4000);
  // Quan torna la connexió, es reprova tot sol
  window.addEventListener('online', function () { [].forEach.call(document.querySelectorAll('.leaflet-container'), function (c) { if (c.querySelector(':scope > .fons-ko')) { reprova(c); } }); });

  function inici() {
    busca(document.body);
    if (!('MutationObserver' in window)) { return; }
    new MutationObserver(function (llista) {
      for (var i = 0; i < llista.length; i++) { var a = llista[i].addedNodes; for (var j = 0; j < a.length; j++) { busca(a[j]); } }
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', inici); } else { inici(); }
})();
