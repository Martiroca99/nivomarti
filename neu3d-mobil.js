// Només interfície. El cercador, les dates per regió i la panoràmica són els del visor.
(() => {
  const esc = document.getElementById('mapa3d');
  if (!esc || !CSS.supports('selector(:has(*))')) return;
  const camp = document.getElementById('n3-busca'), cerca = camp.parentElement;
  const sobre = esc.querySelector('.n3-sobre');
  const estil = document.querySelector('link[href^="neu3d-mobil.css"]');
  if (!estil) return;
  const mobil = matchMedia(estil.media);
  const tanca = {ca:'Tanca la cerca', es:'Cerrar la búsqueda', en:'Close search'}[document.documentElement.lang.slice(0,2)];
  const busca = camp.getAttribute('aria-label');

  function boto(pare, id, controls, etiqueta, icona) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.hidden = true; // Només es mostren amb la fulla d'estil mòbil carregada.
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', controls);
    if (etiqueta) b.setAttribute('aria-label', etiqueta);
    else b.setAttribute('aria-labelledby', controls);
    b.append(icona.cloneNode(true));
    pare.prepend(b);
    return b;
  }
  const lupa = boto(cerca, 'n3-lupa', 'n3-busca', busca, cerca.querySelector('svg'));
  const detall = boto(sobre, 'n3-detall', 'n3-nom n3-data', null, sobre.querySelector('#n3-data-mes svg'));
  const obert = b => b.getAttribute('aria-expanded') === 'true';
  function desplega(b, si) {
    if (si === obert(b)) return;
    b.setAttribute('aria-expanded', String(si));
    if (b === lupa) {
      b.setAttribute('aria-label', si ? tanca : busca);
      if (si) camp.focus({preventScroll:true});
    }
    if (b === detall) sobre.scrollTop = 0;
  }
  function revisa() {
    const actiu = mobil.matches && !!estil.sheet && !esc.matches('.amb-mou,.n3-cmp-on');
    if (actiu === esc.classList.contains('n3-compacte')) return;
    esc.classList.toggle('n3-compacte', actiu);
    lupa.hidden = detall.hidden = !actiu;
    desplega(detall, false);
    desplega(lupa, actiu && document.activeElement === camp);
  }
  revisa();
  estil.addEventListener('load', revisa);
  mobil.addEventListener('change', revisa);
  new MutationObserver(revisa).observe(esc, {attributes:true, attributeFilter:['class']});

  lupa.addEventListener('mousedown', e => e.preventDefault());
  lupa.addEventListener('click', () => {
    const obre = !obert(lupa);
    desplega(detall, false);
    desplega(lupa, obre);
    if (!obre) lupa.focus({preventScroll:true});
  });
  cerca.addEventListener('focusout', e => {
    if (!cerca.contains(e.relatedTarget)) desplega(lupa, false);
  });
  detall.addEventListener('click', () => desplega(detall, !obert(detall)));
  function fora(e) {
    if (obert(detall) && !sobre.contains(e.target)) desplega(detall, false);
    if (obert(lupa) && !cerca.contains(e.target)) desplega(lupa, false);
  }
  document.addEventListener('pointerdown', fora, true);
  document.addEventListener('focusin', fora);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
    // Amb text, el primer Escape l'esborra com sempre.
    const b = obert(detall) ? detall : obert(lupa) && !(e.target === camp && camp.value) ? lupa : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    desplega(b, false);
    b.focus({preventScroll:true});
  }, true);
})();
