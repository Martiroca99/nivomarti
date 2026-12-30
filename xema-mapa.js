// Estacions XEMA (Meteocat) en directe al mapa de la portada: un punt per estació de 1.400 m o més que mesura
// gruix de neu, amb el gruix d'ara al mig, una fletxa cap on bufa el vent i un batec suau (més ràpid com més vent).
// - Dades obertes de la Generalitat (Socrata): lectures nzvn-apee (semihoràries) i estacions yqwd-vj5e.
// - El gruix es neteja amb netejaGruix (comu.js), igual que a la taula d'estacions i a la rajola «Des de la imatge»:
//   només treu els pics impossibles del sensor (per això es demanen 4 dies: finestra dels pics i canvi en 24 h).
//   El número del punt és gruixAra: l'última lectura, la mateixa que surt a meteo.cat. Es refresca cada 10 min (xemaViu).
// - La línia «Des de la imatge del ...» fa servir la mateixa regla que resposta.js (desDe): primera lectura bona
//   després de les 11 h UTC del dia de la imatge, i només quan la imatge té 1,5 dies o més. Així el número del
//   punt i el de la rajola són el mateix.
// - Res es demana fins que la capa és al mapa, i el mapa ja es crea només quan s'hi arriba.
// - Andorra (capaAndorra): els mateixos punts amb les estacions del Servei Meteorològic Nacional d'Andorra. El navegador no
//   pot llegir meteo.ad directament: les llegeix scripts/estacions_andorra.py i en desa un JSON a la branca «andorra-ara».
// - Punts amb una lectura al dia (capaVeines): Pastuïra (ICGC), Météo-France, AEMET, Confederació de l'Ebre i refugis de l'Aragó. Els llegeix
//   scripts/estacions_veines.py (branca «veines-ara»). Són quadrats perquè no són lectures d'ara. Les de Météo-France entren al càlcul del
//   gruix estimat (gruix.js); les altres, no.
(function () {
  'use strict';
  var SOCRATA = 'https://analisi.transparenciacatalunya.cat/resource/';
  var V_GRUIX = '38', V_TEMP = '32';
  var VENTS = [['30', '31', '50'], ['48', '49', '53'], ['46', '47', '56']];   // [velocitat, direcció, ratxa] a 10 m, 6 m i 2 m (el primer que hi hagi)
  var ANDORRA = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/andorra-ara/estacions.json';
  var VEINES = 'https://raw.githubusercontent.com/Martiroca99/nivomarti/veines-ara/estacions.json';
  var VEINES_VELL_H = 36, VEINES_MASSA_VELL_H = 72;   // les dades arriben un cop al dia: esvaïdes a partir de 36 h i fora a partir de 72
  var SEMPRE = ['pastuira', '66067402'];   // Pastuïra i Puigmal: surten a qualsevol zoom, encara que tinguin Ulldeter i Núria al costat
  var IRREGULARS = ['99130024', '99130026'];   // Caborreu i Setúria: salts de 10 cm o més d'una hora a l'altra
  var ALT_MIN = 1400, VELL_H = 3, MASSA_VELL_H = 12;
  // Només el Pirineu i el Prepirineu (l'àmbit comença a 42,1° N): el Montseny (Puig Sesolles, 41,77° N) també passa de 1.400 m
  var LAT_MIN = 42.0;
  // Estacions de gruix de neu que sempre han de sortir al mapa (les mateixes que les d'InfoGruixNEU a observacio.js).
  // Si el Meteocat no n'ha publicat cap lectura bona en 12 h, surten en gris, «sense dades recents», en lloc de desaparèixer.
  var FIXES = ['Z6', 'Z2', 'Z1', 'Z5', 'Z9', 'Z3', 'DG'];
  // Pàgina de cada estació: gruix/NOM.html (scripts/fitxes_gruix.py llegeix la llista d'aquí). En posar una estació nova al mapa, afegeix-la-hi
  var FITXES = {
    Z1: 'bonaigua', Z2: 'boi', Z3: 'malniu', Z5: 'certascan', Z6: 'sasseuva', Z7: 'espot', Z9: 'cadi-nord', ZB: 'saloria', ZC: 'ulldeter',
    ZE: 'port-del-comte', DG: 'nuria', VS: 'lac-redon', YT: 'bonabe', CG: 'mollo-fabert',
    '99130010': 'perafita', '99130011': 'aixas', '99130012': 'bony-de-les-neres', '99130013': 'fonts-d-arinsal', '99130014': 'sorteny',
    '99130019': 'tossa-espiolets', '99130020': 'grau-roig', '99130022': 'coll-ordino', '99130023': 'la-solana', '99130024': 'caborreu',
    '99130025': 'coll-pa', '99130026': 'seturia', '99130027': 'envalira'
  };
  var MESOS = ['gen.', 'febr.', 'març', 'abr.', 'maig', 'juny', 'jul.', 'ag.', 'set.', 'oct.', 'nov.', 'des.'];
  var DIRS = ['del nord', 'del nord-est', "de l'est", 'del sud-est', 'del sud', 'del sud-oest', "de l'oest", 'del nord-oest'];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Un formatador per idioma i decimals, desat a la mateixa funció (crear-ne un per xifra era lent al mòbil; mateix text)
  function nf(x, d) { d = d || 0; var k = 'ca-ES' + '|' + d, f = (nf.c || (nf.c = {}))[k] || (nf.c[k] = new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })); return f.format(Number(x)); }
  function signe(x) { return x > 0 ? '+' + nf(x) : x < 0 ? '−' + nf(-x) : '0'; }
  function iso(d) { return d.toISOString().slice(0, 19); }
  function dataXema(s) { return new Date(String(s).replace(/\.\d+$/, '') + 'Z'); }
  function hora(d) { return d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }); }
  function socrata(t, p, llarga) {   // llarga: consulta que recorre tot l'historial i pot tardar de debò
    var u = SOCRATA + t + '.json?' + Object.keys(p).map(function (k) { return k + '=' + encodeURIComponent(p[k]); }).join('&');
    return llarga || !window.insisteix ? fetch(u).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }) : window.insisteix(u);
  }
  // Un anemòmetre glaçat o colgat marca zero durant hores, i no és calma. Quatre lectures seguides (dues hores) de zero
  // exacte compten com a dada que falta. La mitjana diària oficial del Meteocat tampoc no les hi compta (108 de 118 dies
  // comprovats, 15 estacions, hiverns 2025 i 2026). vels: velocitats, de la més nova a la més antiga.
  var ZEROS_GLACAT = 4, TXT_GLACAT = 'Anemòmetre possiblement glaçat';
  function glacat(vels) { return vels.length >= ZEROS_GLACAT && vels.slice(0, ZEROS_GLACAT).every(function (v) { return v === 0; }); }
  function fa(ms) {
    var m = Math.round(ms / 60000);
    if (m < 60) { return 'fa ' + Math.max(1, m) + ' min'; }
    if (m < 48 * 60) { return 'fa ' + Math.round(m / 60) + '\u00a0h'; }
    return 'fa ' + Math.round(m / 1440) + ' dies';
  }

  // ---------- Dades ----------
  // Des de quan es compta «Des de la imatge del…»: les 11 h UTC del dia de la imatge, si té entre 1,5 i 20 dies; si no, null
  function iniciImatge(dataImatge) {
    var ini = dataImatge ? new Date(dataImatge + 'T11:00:00Z').getTime() : null, dies = ini ? (Date.now() - ini) / 86400000 : 0;
    return dies >= 1.5 && dies <= 20 ? ini : null;
  }
  // Neu nova en 24 h: la pujada més gran dins de les últimes 24 h, amb la mediana de cada 3 h (qualitat/gruix/calibra_24h.py).
  // Un salt de més de 20 cm d'una lectura a l'altra és del sensor: est.salt, i no es dona ni la neu nova ni el canvi al mapa.
  function neuNova(est, s, u) {
    var min = Infinity, ant = null, puja = 0, H = 3600000;
    s.forEach(function (p, i) {
      if (p.x < u.x - 24.5 * H) { return; }
      var v = [];
      for (var j = i; j >= 0 && p.x - s[j].x < 3 * H; j--) { v.push(Math.max(0, s[j].y)); }
      v.sort(function (a, b) { return a - b; });
      var n = v.length, m = n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
      if (ant != null && Math.abs(m - ant) > 20) { est.salt = true; }
      ant = m; min = Math.min(min, m); puja = Math.max(puja, m - min);
    });
    est.nova24 = Math.round(Math.max(puja, est.d24, 0));
  }
  // Afegeix a est el canvi en 24 h i des de la imatge. s: sèrie neta; u: l'última lectura; iniImg: iniciImatge()
  function canvis(est, s, u, iniImg) {
    // Canvi en 24 h: la lectura més pròxima a 24 h abans de l'última (com a molt 2 h de diferència)
    var ref = null;
    s.forEach(function (p) { if (Math.abs(p.x - (u.x - 86400000)) <= 2 * 3600000 && (!ref || Math.abs(p.x - (u.x - 86400000)) < Math.abs(ref.x - (u.x - 86400000)))) { ref = p; } });
    if (ref) { est.d24 = Math.round(u.y - Math.max(0, ref.y)); neuNova(est, s, u); }
    // Des de la imatge: mateixa regla que resposta.js desDe
    if (iniImg) {
      var desImg = s.filter(function (p) { return p.x >= iniImg; });
      if (desImg.length >= 4 && desImg[0].x - iniImg <= 12 * 3600000) {
        var p0 = desImg[0].y, p1 = desImg[desImg.length - 1].y;
        if (!(p0 < 1 && p1 < 1)) { est.dImg = Math.round(p1 - p0); }
      }
    }
  }
  // altMin: per defecte, les de 1.400 m o més (els punts); gruix.js en demana també de més baixes per ajustar l'altitud
  // codi: només aquesta estació (fitxa-gruix.js)
  function carrega(dataImatge, altMin, codi) {
    var ara = Date.now(), ini24 = ara - 96 * 3600000, iniImg = iniciImatge(dataImatge);
    if (!window.lecturesGruix) { return Promise.reject(new Error('comu.js antic')); }   // pestanya oberta mentre es publicava: cal recarregar-la
    return window.lecturesGruix(iniImg ? Math.min(ini24, iniImg) : ini24, codi).then(function (r) {
      var per = {};
      r.forEach(function (l) { (per[l.codi_estacio] = per[l.codi_estacio] || []).push({ x: dataXema(l.data_lectura).getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }); });
      var codis = Object.keys(per);
      if (codi) { codis = [codi]; }
      if (!codis.length) { throw new Error('buit'); }
      if (!codi) { FIXES.forEach(function (c) { if (codis.indexOf(c) < 0) { codis.push(c); } }); }
      var llista = "('" + codis.join("','") + "')", vars = [V_TEMP];
      VENTS.forEach(function (v) { vars.push(v[0], v[1], v[2]); });
      return Promise.all([
        socrata('yqwd-vj5e', { $select: 'codi_estacio, nom_estacio, altitud, latitud, longitud', $where: 'codi_estacio in ' + llista, $limit: 500 }),
        socrata('nzvn-apee', { $select: 'codi_estacio, codi_variable, valor_lectura, data_lectura',
          $where: 'codi_estacio in ' + llista + " AND codi_variable in ('" + vars.join("','") + "') AND data_lectura >= '" + iso(new Date(ara - VELL_H * 3600000)) + "'",
          $order: 'data_lectura DESC', $limit: 20000 }).catch(function () { return []; })
      ]).then(function (res) {
        var ult = {};   // última lectura de cada variable per estació (la llista ve de més nova a més antiga)
        res[1].forEach(function (l) {
          var u = ult[l.codi_estacio] = ult[l.codi_estacio] || {};
          if (!u[l.codi_variable]) { u[l.codi_variable] = { v: Number(l.valor_lectura), t: dataXema(l.data_lectura).getTime(), tot: [] }; }
          u[l.codi_variable].tot.push(Number(l.valor_lectura));
        });
        return res[0].map(function (e) {
          var alt = window.altXema ? altXema(e.altitud) : Number(e.altitud), lat = Number(e.latitud), lon = Number(e.longitud);
          if (!(alt >= (altMin || ALT_MIN)) || !(lat >= LAT_MIN) || !isFinite(lon)) { return null; }
          var s = window.netejaGruix ? netejaGruix(per[e.codi_estacio] || []) : (per[e.codi_estacio] || []);
          var u = window.gruixAra ? gruixAra(s) : s[s.length - 1];
          if (!u || ara - u.x > MASSA_VELL_H * 3600000) {
            if (!codi && FIXES.indexOf(e.codi_estacio) < 0) { return null; }
            return { codi: e.codi_estacio, nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/, ''), alt: alt, lat: lat, lon: lon,
              senseDades: true, gruix: -1, darrera: u ? { v: Math.max(0, Math.round(u.y)), t: u.x } : null };
          }
          var est = { codi: e.codi_estacio, nom: String(e.nom_estacio).replace(/\s*\([\d.]+ m\)/, ''), alt: alt, lat: lat, lon: lon,
            gruix: Math.max(0, Math.round(u.y)), t: u.x, vell: ara - u.x > VELL_H * 3600000, b: Math.round(u.b || 0), valid: !!u.v };
          canvis(est, s, u, iniImg);
          var w = ult[e.codi_estacio] || {};
          VENTS.some(function (v) {
            if (!w[v[0]]) { return false; }
            if (glacat(w[v[0]].tot)) { est.glacat = true; return true; }
            est.vent = Math.round(w[v[0]].v * 3.6);
            if (w[v[1]]) { est.dir = w[v[1]].v; }
            if (w[v[2]]) { est.ratxa = Math.round(w[v[2]].v * 3.6); }
            return true;
          });
          if (w[V_TEMP]) { est.temp = w[V_TEMP].v; }
          return est;
        }).filter(Boolean).sort(function (a, b) { return a.alt - b.alt; });   // les més altes, a sobre
      }).then(function (llista) {
        // Estacions fixes sense lectures recents: busca'n la darrera lectura de gruix (si n'hi ha) per dir-ho clar. Les altres no
        // l'esperen més de 3 s: si arriba després, ja hi serà quan se'n toqui el punt
        var falten = llista.filter(function (e) { return e.senseDades && !e.darrera; });
        return Promise.race([new Promise(function (ok) { setTimeout(ok, 3000); }), Promise.all(falten.map(function (e) {
          return socrata('nzvn-apee', { $select: 'valor_lectura, data_lectura, codi_estat',
            $where: "codi_estacio='" + e.codi + "' AND codi_variable='" + V_GRUIX + "'", $order: 'data_lectura DESC', $limit: 12 }, true)
            .then(function (r) {      // unes quantes, per no quedar-se amb un pic del sensor: la mateixa neteja que les dels últims dies
              var s = r.map(function (l) { return { x: dataXema(l.data_lectura).getTime(), y: Number(l.valor_lectura), v: l.codi_estat === 'V' }; }).reverse();
              var u = window.netejaGruix && window.gruixAra ? gruixAra(netejaGruix(s)) : s[s.length - 1];
              if (u) { e.darrera = { v: Math.max(0, Math.round(u.y)), t: u.x }; } else if (!r.length) { e.mai = true; }
            })
            .catch(function () {});
        }))]).then(function () { return llista; });
      });
    });
  }

  // Estacions d'Andorra (només les que tenen una lectura bona de fa 12 h com a molt)
  function carregaAndorra(dataImatge) {
    return fetch(ANDORRA).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      var ara = Date.now(), iniImg = iniciImatge(dataImatge);
      return d.estacions.map(function (e) {
        var s = netejaGruix(e.gruix.map(function (p) { return { x: p[0] * 1000, y: p[1] }; })), u = gruixAra(s), m = e.meteo;
        if (!u || ara - u.x > MASSA_VELL_H * 3600000) { return null; }
        var est = { codi: e.codi, nom: e.nom, alt: e.alt, lat: e.lat, lon: e.lon, andorra: true,
          gruix: Math.max(0, Math.round(u.y)), t: u.x, vell: ara - u.x > VELL_H * 3600000 };
        canvis(est, s, u, iniImg);
        if (m && ara - m.t * 1000 <= VELL_H * 3600000) {
          if (m.glacat) { est.glacat = true; }   // ho decideix scripts/estacions_andorra.py, que veu totes les hores
          if (m.vent != null) { est.vent = Math.round(m.vent * 3.6); if (m.dir != null) { est.dir = m.dir; } }
          if (m.ratxa != null) { est.ratxa = Math.round(m.ratxa * 3.6); }
          if (m.temp != null) { est.temp = m.temp; }
        }
        return est;
      }).filter(Boolean).sort(function (a, b) { return a.alt - b.alt; });
    });
  }

  // Punts amb una lectura al dia
  function carregaVeines() {
    return fetch(VEINES).then(function (r) { if (!r.ok) { throw new Error(r.status); } return r.json(); }).then(function (d) {
      var ara = Date.now();
      return d.estacions.map(function (e) {
        var s = e.gruix.map(function (p) { return { x: p[0] * 1000, y: p[1] }; }), u = s[s.length - 1];
        if (!u || ara - u.x > VEINES_MASSA_VELL_H * 3600000) { return null; }
        var est = { codi: e.codi, nom: e.nom, alt: e.alt, lat: e.lat, lon: e.lon, veina: e.font, manual: e.manual, web: e.web,
          gruix: Math.max(0, Math.round(u.y)), t: u.x, vell: ara - u.x > VEINES_VELL_H * 3600000 };
        canvis(est, s, u, null);
        return est;
      }).filter(Boolean).sort(function (a, b) { return a.alt - b.alt; });
    });
  }

  // ---------- Dibuix ----------
  // Graons ben separats en lluminositat (es distingeixen també amb daltonisme i en gris); el número ja diu el gruix exacte
  function colorGruix(g) { return g < 1 ? '#64748b' : g < 20 ? '#2563eb' : g < 50 ? '#1d4ed8' : g < 100 ? '#1e3a8a' : '#581c87'; }
  // Què diu el número dels punts: el gruix d'ara o, amb el mapa de les 24 h engegat (gruix.js), la neu nova o el canvi
  var mode = 'total', capes = [];
  // Dia passat (gruix.js): les lectures d'aquell dia en lloc de les d'ara; null, les d'ara
  var antigues = null;
  function valor24(e) { return e.senseDades || e.veina || e.vell || e.salt || e.d24 == null ? null : mode === 'nova' ? e.nova24 : e.d24; }
  function icona24(e) {
    var v = valor24(e), zero = Math.abs(v) < 1, t = mode === 'canvi' ? signe(v) : nf(v), mida = zero ? 18 : t.length > 2 ? 30 : 26;
    return L.divIcon({ className: 'xm-marca' + (zero ? ' xm-seca' : ''), iconSize: [mida, mida], iconAnchor: [mida / 2, mida / 2], popupAnchor: [0, -mida / 2],
      html: '<span class="xm-punt" style="--c:' + (v < 0 ? '#9a3412' : colorGruix(v * 2)) + '"><b>' + (zero ? '<span class="xm-zero">0</span>' : t) + '</b></span>' });
  }
  function icona(e) {
    if (e.senseDades) {
      return L.divIcon({ className: 'xm-marca xm-sense', iconSize: [20, 20], iconAnchor: [10, 10], popupAnchor: [0, -10],
        html: '<span class="xm-punt" style="--c:#64748b;border-style:dashed"><b style="font-size:12px">–</b></span>' });
    }
    // Sense neu, un 0 petit: un cercle gris buit no deia res (la llegenda parla de «gruix ara»)
    var neu = e.gruix >= 1, mida = e.gruix >= 100 ? 30 : neu ? 26 : 18;
    // Batec: 3,6 s amb calma, fins a 1,2 s amb 60 km/h o més
    var dur = e.vent != null ? Math.max(1.2, 3.6 - 2.4 * Math.min(1, e.vent / 60)) : 3.6;
    var fletxa = (e.dir != null && e.vent >= 5)
      ? '<i class="xm-vent" style="transform:rotate(' + Math.round((e.dir + 180) % 360) + 'deg)"><svg viewBox="0 0 12 60" aria-hidden="true"><path d="M6 1 L11 11 L6 8.5 L1 11 Z"/></svg></i>' : '';
    return L.divIcon({
      className: 'xm-marca' + (e.veina ? ' xm-veina' : '') + (neu ? ' xm-neu' : ' xm-seca') + (e.vell ? ' xm-vella' : ''),
      iconSize: [mida, mida], iconAnchor: [mida / 2, mida / 2], popupAnchor: [0, -mida / 2],
      html: '<span class="xm-punt" style="--c:' + colorGruix(e.gruix) + ';--t:' + dur.toFixed(1) + 's;--r:' + (Math.random() * 2).toFixed(2) + 's">' +
        (neu && !e.vell && !e.dia && !e.veina ? '<i class="xm-pols"></i>' : '') + fletxa + '<b>' + (neu ? nf(e.gruix) : '<span class="xm-zero">0</span>') + '</b></span>'
    });
  }
  function fila(et, val, cls) { return '<div class="xm-f' + (cls ? ' ' + cls : '') + '"><span>' + et + '</span><b>' + val + '</b></div>'; }
  // Enllaç a la pàgina de l'estació, en l'idioma de la pàgina i des de qualsevol carpeta (la portada d'Andorra també fa servir aquest mapa)
  var script = typeof document === 'undefined' ? null : document.currentScript, ARREL = script && script.src ? script.src.replace(/[^\/]*$/, '') : '';
  function fitxa(codi) {
    var l = (document.documentElement.lang || 'ca').slice(0, 2);
    return FITXES[codi] ? ARREL + (l === 'es' || l === 'en' ? l + '/' : '') + 'gruix/' + FITXES[codi] + '.html' : null;
  }
  function enllac(e) { var u = fitxa(e.codi); return u ? '<a class="xm-mes xm-fitxa" href="' + u + '">Historial i fiabilitat</a>' : ''; }
  function popup(e, dataImatge) {
    var h = '<div class="xm-pop"><div class="xm-cap"><b translate="no">' + esc(e.nom) + '</b> <span class="xm-alt">' + nf(e.alt) + '\u00a0m</span></div>';
    if (e.senseDades) {
      h += fila('Gruix de neu', '<span>sense dades recents</span>');
      if (e.darrera) {
        var dd = new Date(e.darrera.t);
        h += fila('Última lectura', '<span>' + (e.darrera.v >= 1 ? nf(e.darrera.v) + '\u00a0cm' : 'sense neu') + '</span><br><small>' +
          dd.getDate() + ' ' + MESOS[dd.getMonth()] + ' · ' + hora(dd) + '</small>');
      }
      return h + '<p class="xm-peu"><span>El Meteocat no n\'ha publicat cap lectura de gruix en les últimes 12 hores' +
        (e.mai ? ' ni abans' : '') + '.</span> <span>Pot ser una avaria del sensor o de la transmissió.</span>' +
        '<br><span>XEMA, Servei Meteorològic de Catalunya.</span></p>' +
        '<button type="button" class="xm-mes" data-codi="' + esc(e.codi) + '">Mira els últims 15 dies</button>' + enllac(e) + '</div>';
    }
    if (e.dia) {
      h += fila('Gruix de neu', e.gruix >= 1 ? nf(e.gruix) + '\u00a0cm' : '<span>sense neu</span>');
      if (e.nova24 != null) { h += fila('Neu nova en 24\u00a0h', nf(e.nova24) + '\u00a0cm'); }
      if (e.d24 != null) { h += fila('Canvi en 24\u00a0h', e.d24 === 0 ? '<span>igual</span>' : signe(e.d24) + '\u00a0cm', e.d24 > 0 ? 'xm-puja' : e.d24 < 0 ? 'xm-baixa' : ''); }
      var q = e.dia.split('-');
      return h + '<p class="xm-peu"><span>Gruix del migdia del ' + Number(q[2]) + ' ' + MESOS[Number(q[1]) - 1] + ' ' + q[0] + '</span><br>' +
        window.credit(e.andorra ? 'smn' : 'xema') + '.' + '</p>' + enllac(e) + '</div>';
    }
    h += fila('Gruix de neu', e.gruix >= 1 ? nf(e.gruix) + '\u00a0cm' : '<span>sense neu</span>');
    if (mode === 'nova' && valor24(e) != null) { h += fila('Neu nova en 24\u00a0h', nf(e.nova24) + '\u00a0cm'); }
    if (e.d24 != null) { h += fila('Canvi en 24\u00a0h', e.d24 === 0 ? '<span>igual</span>' : signe(e.d24) + '\u00a0cm', e.d24 > 0 ? 'xm-puja' : e.d24 < 0 ? 'xm-baixa' : ''); }
    if (e.veina) {
      var dv = new Date(e.t);
      return h + '<p class="xm-peu"><span>Lectura del ' + dv.getDate() + ' ' + MESOS[dv.getMonth()] + (e.veina === 'fam' ? '' : ' a les ' + hora(dv)) + '</span> · <span>' + fa(Date.now() - e.t) + '</span><br>' +
        (e.manual ? '<span>Mesura feta a mà.</span>' : '<span>Estació automàtica.</span>') + ' <span>' + (e.veina === 'aemet' || e.veina === 'che' ? 'Les dades arriben unes quantes vegades al dia.' : 'Les dades arriben un cop al dia.') + '</span><br>' +
        (e.veina === 'icgc' ? '<span>Xifra llegida del gràfic que publica l\'ICGC.</span><br>' : '') +
        window.credit(e.veina === 'icgc' ? 'icgc-info' : e.veina) + '.' + (e.veina === 'icgc' ? '' : ' <span>Dades sense validar.</span>') + '</p>' +
        (e.web && /^https:\/\//.test(e.web) ? '<a class="xm-mes xm-fitxa" href="' + esc(e.web) + '" target="_blank" rel="noopener">Web del refugi</a>' : '') + '</div>';
    }
    if (e.dImg != null && dataImatge) {
      var d = new Date(dataImatge + 'T12:00:00');
      h += fila('Des de la imatge del ' + d.getDate() + ' ' + MESOS[d.getMonth()], e.dImg === 0 ? '<span>igual</span>' : signe(e.dImg) + '\u00a0cm', e.dImg > 0 ? 'xm-puja' : e.dImg < 0 ? 'xm-baixa' : '');
    }
    if (e.vent != null) {
      h += fila('Vent', nf(e.vent) + '\u00a0km/h' + (e.dir != null && e.vent >= 5 ? ' <span>' + DIRS[Math.round(e.dir / 45) % 8] + '</span>' : '') +
        (e.ratxa != null && e.ratxa > e.vent ? '<br><small><span>ratxa</span> ' + nf(e.ratxa) + '\u00a0km/h</small>' : ''));
    }
    if (e.glacat) { h += fila('Vent', '<span>sense dada</span><br><small>' + TXT_GLACAT + '</small>'); }
    if (e.temp != null) { h += fila('Temperatura', (e.temp < 0 ? '−' + nf(-e.temp, 1) : nf(e.temp, 1)) + '\u00a0°C'); }
    h += '<p class="xm-peu"><span>Lectura de les ' + hora(new Date(e.t)) + '</span> · <span>' + fa(Date.now() - e.t) + '</span>' +
      (e.vell ? ' · <span>sense dades noves</span>' : '') + '<br>' + window.credit(e.andorra ? 'smn' : 'xema') + '. ' +
      (e.valid ? '<span>Lectura validada.</span>' : e.b ? '<span>Lectura en brut, corregida amb les que el Meteocat ja ha validat:</span> ' + signe(-e.b) + '\u00a0cm.' : '<span>Dades sense validar.</span>') + '</p>' +
      (e.andorra ? '' : '<button type="button" class="xm-mes" data-codi="' + esc(e.codi) + '">Mira els últims 15 dies</button>') + enllac(e) + '</div>';
    return h;
  }
  // «Mira els últims 15 dies»: obre la pestanya d'estacions de la secció d'observació i hi tria l'estació
  function obreSerie(codi) {
    var tab = document.getElementById('tab-xema');
    if (!tab) { return; }
    tab.click();
    var n = 0, t = setInterval(function () {
      var tr = document.querySelector('#x-files tr[data-codi="' + codi + '"]');
      if (tr || ++n > 40) {
        clearInterval(t);
        var on = document.getElementById('p-xema');
        if (tr) { tr.click(); } else if (on) { on.scrollIntoView({ behavior: 'smooth', block: 'center' }); }   // tr.click: observacio.js porta fins al gràfic
      }
    }, 200);
  }

  // ---------- Capa ----------
  // XemaMapa.capa(mapa, ctrlCapes, { data: 'AAAA-MM-DD' de la imatge, actiu: true })
  function capa(mapa, ctrl, op) {
    var g = crea(mapa, ctrl, op, carrega, 'Estacions XEMA ara'), posa = function () { separa(mapa, g); };
    var mida = function () {
      mapa.getContainer().classList.toggle('xm-lluny', lluny(mapa));
      document.querySelectorAll('#ll-xema > span').forEach(function (el) { el.hidden = lluny(mapa); });   // la llegenda no explica fletxes que no hi són
    };
    mapa.on('zoomend', mida); mapa.whenReady(mida);
    mapa.on('zoomend estacions', posa); g.on('add', posa);
    return g;
  }
  // De lluny, les marques són més petites, sense fletxa de vent ni batec (.xm-lluny, index.html): tapen menys neu. No n'hi surten més:
  // les que es trien segons si hi caben (capaAndorra, capaVeines) fan servir la distància de sempre, XOCA
  var ZOOM_PROP = 10, COSTAT = 24, XOCA = 29;
  function lluny(mapa) { return mapa.getZoom() < ZOOM_PROP; }
  function toquen(mapa) {
    var f = lluny(mapa);
    return function (p, q) { return f ? Math.abs(q.x - p.x) < COSTAT && Math.abs(q.y - p.y) < COSTAT : Math.hypot(q.x - p.x, q.y - p.y) < XOCA; };
  }
  // On es pinta una marca: el seu lloc més els píxels que s'ha apartat
  function onEs(mapa, m) { var p = mapa.latLngToContainerPoint(m.getLatLng()), d = m.desv; return d ? { x: p.x + d.x, y: p.y + d.y } : p; }
  function desvia(m, p, lloc) {
    var el = m.getElement(), mida = m.options.icon.options.iconSize;
    m.desv = { x: lloc.x - p.x, y: lloc.y - p.y };
    if (el) { el.style.marginLeft = Math.round(m.desv.x - mida[0] / 2) + 'px'; el.style.marginTop = Math.round(m.desv.y - mida[1] / 2) + 'px'; }
  }
  // Les estacions de la XEMA surten sempre totes: si dues es tapen (Núria i Ulldeter), la més baixa s'aparta uns píxels
  var APARTA_MAX = 24;
  function separa(mapa, g) {
    if (!mapa.hasLayer(g)) { return; }
    var posats = [], toca = toquen(mapa);
    g.getLayers().sort(function (a, b) { return b.alt - a.alt; }).forEach(function (m) {
      var p = mapa.latLngToContainerPoint(m.getLatLng()), lloc = aparta(p, posats, toca);
      if (Math.hypot(lloc.x - p.x, lloc.y - p.y) > APARTA_MAX) { lloc = p; }
      desvia(m, p, lloc);
      posats.push(lloc);
    });
  }
  // Andorra és petita: de lluny només es pinten les estacions que caben sense tapar-se, tapar les catalanes ni tapar el
  // botó de tornada de la pàgina d'Andorra; en apropar el mapa surten totes
  function capaAndorra(mapa, ctrl, op) {
    var g = crea(mapa, ctrl, op, carregaAndorra, 'Estacions d\'Andorra ara');
    function tria() {
      if (!mapa.hasLayer(g)) { return; }
      var boto = document.querySelector('.regio-nom a'), cont = mapa.getContainer().getBoundingClientRect(), posats = [];
      var b = boto && mapa.getContainer().contains(boto) ? boto.getBoundingClientRect() : null;
      mapa.eachLayer(function (m) {   // les de la XEMA ja hi són (per les coordenades: just després d'un zoom el dibuix encara es mou)
        if (m.codi && !m.font && !g.hasLayer(m)) { posats.push(onEs(mapa, m)); }
      });
      var xoca = function (p, q) { return Math.hypot(q.x - p.x, q.y - p.y) < XOCA; };
      var caben = g.getLayers().map(function (m) { return { m: m, p: mapa.latLngToContainerPoint(m.getLatLng()) }; }).filter(function (o) {
        var x = o.p.x + cont.left, y = o.p.y + cont.top;
        return !posats.some(function (q) { return xoca(q, o.p); }) && !(b && x > b.left - 16 && x < b.right + 16 && y > b.top - 16 && y < b.bottom + 24);
      });
      // El grup amb més estacions que no es tapen entre elles; a igualtat, el de més altitud i sense els sensors irregulars (són 13: es proven totes les combinacions)
      var millor = [], nota = -1;
      (function prova(k, tria, suma) {
        if (k === caben.length) { var n = tria.length * 1e5 + suma; if (n > nota) { nota = n; millor = tria; } return; }
        var o = caben[k];
        if (!tria.some(function (q) { return xoca(q.p, o.p); })) { prova(k + 1, tria.concat(o), suma + (IRREGULARS.indexOf(o.m.codi) < 0 ? o.m.alt : 0)); }
        prova(k + 1, tria, suma);
      })(0, [], 0);
      g.getLayers().forEach(function (m) {
        var el = m.getElement();
        if (el) { el.style.display = millor.some(function (o) { return o.m === m; }) ? '' : 'none'; }
      });
    }
    mapa.on('zoomend estacions', function () { setTimeout(tria, 0); });
    g.on('add', function () { setTimeout(tria, 0); });
    setTimeout(tria, 1500);   // el botó entra al mapa amb una animació
    return g;
  }
  // El lloc lliure més proper a p, on no toca cap dels posats (els punts fan 26 px). Si no n'hi ha cap a prop, el seu
  function aparta(p, posats, toca) {
    toca = toca || function (a, b) { return Math.hypot(b.x - a.x, b.y - a.y) < 26; };
    for (var r = 0; r <= 45; r++) {
      for (var a = 0; a < (r ? 36 : 1); a++) {
        var x = p.x + r * Math.cos(a * Math.PI / 18), y = p.y + r * Math.sin(a * Math.PI / 18);
        if (posats.every(function (q) { return !toca({ x: x, y: y }, q); })) { return { x: x, y: y }; }
      }
    }
    return p;
  }
  // Els punts amb una lectura al dia deixen passar davant les estacions en directe: només es pinten els que caben entre elles.
  // Entre dos que es tapen, primer les de Catalunya, després les automàtiques i després el més alt
  // Les de SEMPRE no s'amaguen mai: si una altra les tapa, s'aparten uns píxels fins que es toquen; en acostar-se tornen al seu lloc
  function capaVeines(mapa, ctrl, op) {
    var g = crea(mapa, ctrl, op, carregaVeines, 'Punts amb una lectura al dia', 'xm-mostra xm-mostra-veina');
    function tria() {
      if (!mapa.hasLayer(g)) { return; }
      var toca = toquen(mapa), posats = [];   // el lloc surt de les coordenades, no del dibuix: just després d'un zoom els punts encara es mouen
      mapa.eachLayer(function (m) {
        var el = m.codi && !m.font && m.getElement();
        if (el && el.style.display !== 'none') { posats.push(onEs(mapa, m)); }   // les amagades no fan nosa
      });
      g.getLayers().sort(function (a, b) { return SEMPRE.indexOf(b.codi) - SEMPRE.indexOf(a.codi) || (a.font === 'mf') - (b.font === 'mf') || !!a.manual - !!b.manual || b.alt - a.alt; }).forEach(function (m) {
        var el = m.getElement(), p = mapa.latLngToContainerPoint(m.getLatLng()), fixa = SEMPRE.indexOf(m.codi) >= 0;
        if (fixa && el) {
          var lloc = aparta(p, posats, toca);
          desvia(m, p, lloc);
          p = lloc;
        }
        var cap = fixa || !posats.some(function (q) { return Math.hypot(q.x - p.x, q.y - p.y) < XOCA; });
        if (cap) { posats.push(p); }
        if (el) { el.style.display = cap ? '' : 'none'; }
      });
    }
    // Després de capaAndorra, que tria les seves amb un setTimeout de 0
    mapa.on('zoomend estacions', function () { setTimeout(tria, 30); });
    mapa.on('overlayadd overlayremove', function () { setTimeout(tria, 30); });
    g.on('add', function () { setTimeout(tria, 30); });
    setTimeout(tria, 1600);
    return g;
  }
  // ---------- Teclat ----------
  // Totes les marques d'un mapa són una sola parada del tabulador (n'hi ha més de quaranta): amb les fletxes es passa a la més
  // propera cap a aquell costat, amb Retorn se n'obre la fitxa i amb Escapada es tanca. La parada és l'última on s'ha estat o, si no es veu, la més cèntrica.
  var FLETXES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  function marques(mapa) {
    var r = [];
    mapa.eachLayer(function (m) { var el = m.codi && m.getElement && m.getElement(); if (el && el.style.display !== 'none') { r.push({ m: m, el: el, p: onEs(mapa, m) }); } });
    return r;
  }
  // La marca més propera a p dins del quadrant de la direcció d (els de més enllà de 45° són d'una altra fletxa); null si no n'hi ha
  function seguent(p, d, llista) {
    var millor = null, dist = Infinity;
    llista.forEach(function (o) {
      var x = o.p.x - p.x, y = o.p.y - p.y, endavant = x * d[0] + y * d[1], costat = Math.abs(x * d[1]) + Math.abs(y * d[0]);
      if (endavant <= 0 || costat > endavant) { return; }
      if (endavant + costat < dist) { dist = endavant + costat; millor = o; }
    });
    return millor;
  }
  function unaParada(mapa) {
    if (mapa.xmParada) { return mapa.xmParada; }
    var codi = null, cont = mapa.getContainer(), espera = null;
    function posa() {
      espera = null;
      var mida = mapa.getSize(), tots = marques(mapa), es = null, dist = Infinity;
      tots.forEach(function (o) { if (o.el === document.activeElement) { codi = o.m.codi; } });
      tots.forEach(function (o) {
        var dins = o.p.x >= 0 && o.p.y >= 0 && o.p.x <= mida.x && o.p.y <= mida.y;
        var n = (dins ? 0 : 1e6) + (o.m.codi === codi ? 0 : 1 + Math.hypot(o.p.x - mida.x / 2, o.p.y - mida.y / 2));
        if (n < dist) { dist = n; es = o; }
      });
      mapa.eachLayer(function (m) { var el = m.codi && m.getElement && m.getElement(); if (el) { el.tabIndex = es && el === es.el ? 0 : -1; } });
    }
    // Després de les tries d'Andorra i dels punts amb una lectura al dia (30 ms), que amaguen marques
    function aviat() { if (!espera) { espera = setTimeout(posa, 60); } }
    mapa.on('estacions moveend overlayadd overlayremove', aviat);
    setTimeout(aviat, 1650);
    cont.addEventListener('focusin', function (ev) { if (ev.target.classList.contains('xm-marca')) { aviat(); } });
    cont.addEventListener('keydown', function (ev) {
      var ob = ev.key === 'Escape' && marques(mapa).filter(function (o) { return o.m.isPopupOpen(); })[0];
      if (ob) { ev.stopPropagation(); mapa.closePopup(); ob.el.focus({ preventScroll: true }); return; }   // es tanca la fitxa i es torna a la marca
      var d = FLETXES[ev.key];
      if (!d || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || !ev.target.classList.contains('xm-marca')) { return; }
      ev.preventDefault();   // ni la pàgina ni el mapa es mouen amb la mateixa tecla
      ev.stopPropagation();
      var tots = marques(mapa), ara = tots.filter(function (o) { return o.el === ev.target; })[0], o = ara && seguent(ara.p, d, tots);
      if (o) { o.el.focus({ preventScroll: true }); }   // si és fora, Leaflet hi mou el mapa
    });
    mapa.xmParada = { posa: posa };
    return mapa.xmParada;
  }
  function crea(mapa, ctrl, op, carrega, nom, mostraCls) {
    op = op || {};
    unaParada(mapa);
    var g = L.layerGroup(), estat = 'res', mobil = window.matchMedia('(max-width: 600px)').matches;
    var etiqueta = '<span class="xm-etiq"><i class="' + (mostraCls || 'xm-mostra') + '" aria-hidden="true"></i>' + nom + '</span>';
    var darrera = null;
    capes.push(function () { if (darrera) { pinta(darrera); } });
    function pinta(llista) {
      darrera = llista;
      if (antigues) { llista = antigues.filter(function (e) { return carrega !== carregaVeines && e.alt >= ALT_MIN && !!e.andorra === (carrega === carregaAndorra); }); }
      var focus = null;   // redibuixar les marques no ha de fer perdre el lloc a qui hi va amb el teclat
      g.eachLayer(function (m) { if (m.getElement() && m.getElement() === document.activeElement) { focus = m.codi; } });
      g.clearLayers();
      llista.forEach(function (e) {
        if (mode !== 'total' && valor24(e) == null) { return; }
        var m = L.marker([e.lat, e.lon], { icon: mode === 'total' ? icona(e) : icona24(e), title: e.nom + ' · ' + (mode !== 'total' ? (mode === 'canvi' ? signe(e.d24) : nf(e.nova24)) + '\u00a0cm' : e.senseDades ? 'sense dades recents' : e.gruix >= 1 ? nf(e.gruix) + '\u00a0cm' : 'sense neu'), riseOnHover: true, zIndexOffset: e.gruix >= 1 ? 100 : e.senseDades ? -100 : 0 });
        m.bindPopup(function () { return popup(e, op.data); }, { className: 'xm-popup', maxWidth: mobil ? 224 : 260, minWidth: mobil ? 190 : 200, autoPanPaddingTopLeft: L.point(54, 10), autoPanPaddingBottomRight: L.point(10, 24) });
        m.alt = e.alt; m.codi = e.codi; m.manual = e.manual; m.font = e.veina;
        m.on('add', function () { this.getElement().setAttribute('aria-label', this.options.title); });   // la xifra sola («18») no diu de quina estació és
        g.addLayer(m);
        if (m.codi === focus && m.getElement()) { m.getElement().focus({ preventScroll: true }); }
      });
      cita(llista);
      mapa.fire('estacions');
    }
    // De qui són les mesures, també a les fonts del mapa (només les que hi surten)
    var fonts = '';
    g.getAttribution = function () { return fonts; };
    function cita(llista) {
      var ks = [];
      llista.forEach(function (e) { var k = e.veina === 'icgc' ? 'icgc-info' : e.veina || (e.andorra ? 'smn' : 'xema'); if (ks.indexOf(k) < 0) { ks.push(k); } });
      var nova = ks.length ? window.credit.apply(null, ks) : '', c = mapa.hasLayer(g) && mapa.attributionControl;
      if (nova === fonts) { return; }
      if (c && fonts) { c.removeAttribution(fonts); }
      fonts = nova;
      if (c && fonts) { c.addAttribution(fonts); }
    }
    // En directe (comu.js xemaViu): cada 10 minuts es tornen a demanar les lectures i es redibuixen els punts,
    // si la capa és al mapa i no hi ha cap fitxa d'estació oberta (no se li tanca a qui l'està llegint)
    var viu = false;
    function llegint() {
      var oberta = false;
      g.eachLayer(function (m) { if (m.isPopupOpen && m.isPopupOpen()) { oberta = true; } });
      return oberta;
    }
    function actualitza() {
      if (!mapa.hasLayer(g)) { return; }
      if (estat !== 'fet') { omple(); return; }   // la primera càrrega va fallar: es torna a provar
      if (llegint()) { return; }
      carrega(op.data).then(pinta).catch(function () {});
    }
    // Si les lectures des de la imatge encara no hi són al cap de 5 segons, els punts surten amb les dels últims dies: només els
    // falta la línia «des de la imatge», que s'hi afegeix quan arriben
    // Si el Meteocat no respon, es diu a qui ha posat la capa (esdeveniment «estacions») i es torna a provar dues vegades més, sense
    // esperar els 10 minuts: el mapa es quedava sense els cercles i ningú no deia que en faltaven
    var represes = 0;
    function falla() {
      estat = 'res'; g.fire('estacions', { ok: false });
      if (represes++ < 2) { setTimeout(function () { if (mapa.hasLayer(g)) { omple(); } }, 40000); }
    }
    function omple() {
      if (estat !== 'res') { return; }
      estat = 'carregant';
      if (!viu && window.xemaViu) { viu = true; xemaViu(actualitza); }   // també si aquesta càrrega falla
      var tot = false, curta = false, rellotge = op.data && setTimeout(ambLesUltimes, 5000);
      function ambLesUltimes() {
        clearTimeout(rellotge); if (curta) { return; } curta = true;
        carrega(null).then(function (llista) { if (!tot) { estat = 'fet'; pinta(llista); g.fire('estacions', { ok: true }); } }).catch(function () { if (!tot) { falla(); } });
      }
      carrega(op.data).then(function (llista) {
        tot = true; clearTimeout(rellotge);
        if (estat === 'fet' && llegint()) { return; }
        estat = 'fet';
        pinta(llista); g.fire('estacions', { ok: true });
      }).catch(function () { if (op.data) { ambLesUltimes(); } else { falla(); } });
    }
    mapa.on('popupopen', function (ev) {
      var b = ev.popup.getElement() && ev.popup.getElement().querySelector('button.xm-mes');
      if (b) { b.addEventListener('click', function () { mapa.closePopup(); obreSerie(b.getAttribute('data-codi')); }); }
    });
    g.on('add', omple);
    if (ctrl) { ctrl.addOverlay(g, etiqueta); }
    if (op.actiu !== false) { g.addTo(mapa); }
    return g;
  }

  function mostra(m) { if (m !== mode) { mode = m; capes.forEach(function (f) { f(); }); } }   // 'total', 'nova' o 'canvi'

  function passat(llista) { if (llista !== antigues) { antigues = llista && llista.slice().sort(function (a, b) { return a.alt - b.alt; }); capes.forEach(function (f) { f(); }); } }

  window.XemaMapa = { mostra: mostra, passat: passat, capa: capa, capaAndorra: capaAndorra, capaVeines: capaVeines, carrega: carrega, carregaAndorra: carregaAndorra, carregaVeines: carregaVeines, aparta: aparta, seguent: seguent, fitxa: fitxa, glacat: glacat, TXT_GLACAT: TXT_GLACAT };
})();
