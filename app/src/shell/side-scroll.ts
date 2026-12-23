const HEADER = 80; // cabeçalho fixo (64) + respiro
const GAP = 16;

/**
 * Ref de coluna lateral com rolagem própria: guarda em `--side-max` a altura que cabe da posição dela até o fim da
 * tela. Sem isso, com a página no topo, o fim da coluna ficaria fora da tela e sem como chegar nele.
 */
export function sideScroll(el: HTMLElement | null) {
  if (!el) return;
  const fit = () => el.style.setProperty('--side-max', `${Math.round(innerHeight - Math.max(HEADER, el.getBoundingClientRect().top) - GAP)}px`);
  const seen = new ResizeObserver(fit);
  fit();
  seen.observe(document.body);
  addEventListener('scroll', fit, {passive: true});
  addEventListener('resize', fit);
  return () => { seen.disconnect(); removeEventListener('scroll', fit); removeEventListener('resize', fit); };
}

/** Ref do painel que abre dentro da coluna lateral: ao trocar de item, a coluna volta ao topo para mostrá-lo. */
export function showFromTop(el: HTMLElement | null) {
  el?.parentElement?.scrollTo(0, 0);
}
