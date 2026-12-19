// Escolha da voz do navegador. Funções puras.

/** O Chrome do Android informa o idioma da voz como en_US; o resto do app usa en-US. */
export const voiceLang = voice => String(voice?.lang ?? '').replace(/_/g, '-');

/** Voz inglesa a usar: en-US, depois en-GB, depois qualquer inglês; dentro de cada grupo, a padrão e a do aparelho primeiro.
 * Devolve null quando não há voz em inglês (o navegador usa a dele). */
export function pickEnglishVoice(voices) {
  const english = (voices ?? []).filter(v => /^en(-|$)/i.test(voiceLang(v)));
  if (!english.length) return null;
  const group = v => { const l = voiceLang(v).toLowerCase(); return l === 'en-us' ? 0 : l === 'en-gb' ? 1 : 2; };
  const score = v => group(v) * 4 + (v.default ? 0 : 2) + (v.localService ? 0 : 1);
  return [...english].sort((a, b) => score(a) - score(b))[0];
}

/** Velocidade da voz do navegador: a do player vezes 0,9 (a voz do navegador é mais rápida que a da IA), entre 0,5 e 2. */
export const browserRate = rate => Math.min(2, Math.max(0.5, Math.round(rate * 0.9 * 100) / 100));
