  // Integrat a la portada regional per regions.py, dins el mateix àmbit que pintaResum.
  function textRegio(ca, es, en) {
    return ({es: es, en: en})[document.documentElement.lang.slice(0, 2)] || ca;
  }
  function diaRegio(d) { return d.split('-').reverse().join('/'); }
  function mosaicRegio(a, capes, falta) {
    var locals = a.est && a.est.zones || {};
    var dates = [a.data].concat(capes && capes.omple || [], Object.keys(locals).map(function (k) {
      return locals[k].data || a.est.data;
    })).sort();
    var nota = falta.querySelector('.interval-mosaic');
    if (nota) { nota.remove(); }
    if (dates[0] === dates[dates.length - 1]) { return; }
    falta.hidden = false;
    nota = document.createElement('span');
    nota.className = 'interval-mosaic';
    nota.setAttribute('translate', 'no');
    falta.appendChild(nota);
    nota.textContent = '. ' + textRegio('Mosaic regional', 'Mosaico regional', 'Regional mosaic') +
      ' · ' + diaRegio(dates[0]) + ' – ' + diaRegio(dates[dates.length - 1]) + '. ' +
      textRegio('Toca un punt per consultar-ne la data. El farciment no entra al recompte',
        'Toca un punto para consultar su fecha. El relleno no entra en el recuento',
        'Tap a point to check its date. Gap fills are excluded from the figures');
  }
  // La fitxa desplegable tampoc ha de presentar com a fiables les cotes d'una zona tapada.
  function fitxaVisible(z) {
    var pct = document.getElementById('fz-pct');
    var motiu = document.getElementById('fz-cota-d');
    if (!(z.pct_sense_dades > MAX_TAPAT)) {
      pct.removeAttribute('translate');
      motiu.removeAttribute('translate');
      return true;
    }
    pct.setAttribute('translate', 'no');
    motiu.setAttribute('translate', 'no');
    document.getElementById('fz-ha').textContent = '–';
    document.getElementById('fz-cota').textContent = '–';
    pct.textContent = Number((100 - z.pct_sense_dades).toFixed(1)).toLocaleString(document.documentElement.lang) +
      textRegio(' % visible', ' % visible', ' % visible');
    motiu.textContent = textRegio('Visibilitat insuficient', 'Visibilidad insuficiente', 'Insufficient visibility');
    return false;
  }
  function detallRegio(zona, z, det, bons) {
    var a = sencer(), feble = z.pct_sense_dades > MAX_TAPAT;
    var decimal = function (v) { return Number(v.toFixed(2)).toLocaleString(document.documentElement.lang); };
    var km2 = function (ha) { return decimal(ha / 100) + ' km²'; };
    var frase = document.getElementById('ra-frase');
    var visible = z.pct_sense_dades == null ? null : 100 - z.pct_sense_dades;
    var fora = !actual.base && a.fora && a.fora[zona];
    var estat = window.estatDada && window.estatDada(actual.data);
    var av = document.querySelector('[data-avis-regio]');
    if (av && estat) {
      av.style.visibility = av.style.height = '';
      av.hidden = estat.estat === 'recent';
      av.textContent = av.hidden ? '' : (zona === ZONA_TOTA ?
        textRegio('Total regional', 'Total regional', 'Regional total') : nomZona(zona)) + ' · ' +
        diaRegio(actual.data) + ' · ' + estat.dies + textRegio(' dies. La neu pot haver canviat.',
          ' días. La nieve puede haber cambiado.', ' days old. Snow cover may have changed.');
    }
    document.querySelectorAll('#resum-ara .ra-xifres, #resum-ara .ra-repe, .xifra[data-origen="cota"], .xifra[data-origen="orient"]').forEach(function (el) {
      if (feble) { el.style.setProperty('display', 'none', 'important'); } else { el.style.removeProperty('display'); }
    });
    if (feble) {
      var d = vistaClara(zona), anterior = (serie.dies || []).find(function (x) { return x.data === d; });
      var ha = anterior && anterior.zones[zona].neu_est_ha;
      frase.hidden = false;
      frase.textContent = ha != null ? textRegio('Última estimació amb prou visibilitat', 'Última estimación con suficiente visibilidad',
        'Last estimate with sufficient visibility') + ' · ' + diaRegio(d) + ' · ' + km2(ha) :
        textRegio('Sense estimació fiable', 'Sin estimación fiable', 'No reliable estimate');
    }
    if (visible != null) {
      det.push(textRegio('Terreny analitzat visible', 'Terreno analizado visible', 'Visible share of analysed terrain') +
        ' · ' + decimal(visible) + ' %' + (fora ? ' · ' + decimal(fora) + textRegio(' % fora de la passada', ' % fuera de la pasada', ' % outside the swath') : '') + '.');
    }
    if (visible === 0) {
      det.push(textRegio('Superfície indeterminada.', 'Superficie indeterminada.', 'Snow cover unknown.'));
    } else if (z.neu_obs_ha != null && z.neu_est_ha != null) {
      var inf = z.neu_est_ha - z.neu_obs_ha;
      det.push((feble ? textRegio('Estimació poc fiable', 'Estimación poco fiable', 'Low-confidence estimate') :
        textRegio('Estimació', 'Estimación', 'Estimate')) + ' · ' + km2(z.neu_est_ha) + ' = ' +
        km2(z.neu_obs_ha) + ' ' + msgNeu().obs + ' + ' + km2(inf) + ' ' + msgNeu().est +
        (inf > 0 && z.neu_est_ha > 0 ? ' (' + decimal(100 * inf / z.neu_est_ha) + ' %)' : '') + '.');
      if (z.sense_suport_ha > 0) {
        det.push(textRegio('Terreny en franges sense observacions', 'Terreno en franjas sin observaciones',
          'Terrain in elevation bands without observations') + ' · ' + km2(z.sense_suport_ha) + '. ' +
          textRegio('Si només variem la neu d’aquestes franges', 'Si solo variamos la nieve de estas franjas',
            'Varying snow cover in these bands alone') + ' · ' + km2(z.neu_est_ha) + ' – ' +
          km2(z.neu_est_ha + z.sense_suport_ha) + '.');
      }
    }
    if (zona === ZONA_TOTA && z.neu_est_ha > z.neu_obs_ha) {
      det.push(textRegio('El total extrapola per franges de 100 m del conjunt de la regió. Pot diferir de la suma per zones.',
        'El total extrapola por franjas de 100 m del conjunto de la región. Puede diferir de la suma por zonas.',
        'The total uses 100 m elevation bands across the region. It can differ from the sum of local estimates.'));
    }
    if (zona === ZONA_TOTA && bons.length) {
      det.push(textRegio('Passades útils per zones, sense renovar el total', 'Pasadas útiles por zonas, sin renovar el total',
        'Passes used locally, leaving the regional total unchanged') + ' · ' +
        Array.from(new Set(bons)).sort().map(diaRegio).join(', ') + '.');
    }
    if (zona === ZONA_TOTA && a.revisio) {
      var motius = {
        pendent: textRegio('Falten peces', 'Faltan piezas', 'Incomplete scene'),
        prefiltre_scl: textRegio('Prefiltre de cobertura i núvols', 'Prefiltro de cobertura y nubes', 'Coverage and cloud prefilter'),
        visibilitat: textRegio('Menys del 50 % visible', 'Menos del 50 % visible', 'Less than 50% visible'),
        nuvol_glac: textRegio('Núvol de glaç', 'Nube de hielo', 'Ice cloud')
      };
      Object.keys(motius).forEach(function (k) {
        var ds = Object.keys(a.revisio).filter(function (d) { return a.revisio[d] === k; }).sort();
        if (ds.length) { det.push(motius[k] + ' · ' + ds.map(diaRegio).join(', ') + '.'); }
      });
    }
    // Una correcció de la mateixa imatge no és una adquisició nova.
    try {
      var clau = 'neu-observada:' + window.regio + ':' + zona;
      var abans = JSON.parse(sessionStorage.getItem(clau) || 'null');
      var valor = [z.neu_obs_ha, z.neu_est_ha, z.pct_sense_dades].join('/');
      var canvi = !!(abans && abans.data === actual.data && (abans.canvi || abans.valor !== valor));
      sessionStorage.setItem(clau, JSON.stringify({data: actual.data, valor: valor, canvi: canvi}));
      if (canvi) { det.push(textRegio('Revisió de la mateixa imatge.', 'Revisión de la misma imagen.', 'Same image, revised figures.')); }
    } catch (e) { /* emmagatzematge desactivat */ }
    if (a.actualitzat && !isNaN(Date.parse(a.actualitzat))) {
      det.push(textRegio('Processament', 'Procesamiento', 'Processed') + ' · ' +
        new Date(a.actualitzat).toLocaleString(document.documentElement.lang, {
          timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
        }) + '.');
    }
  }
