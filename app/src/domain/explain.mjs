// Explicação da expressão de um card: o que explicar, o pedido à IA e a leitura da resposta. Funções puras.
const MAX_LABEL = 40;
const MAX_FIELD = 600;
const MAX_EXAMPLES = 2;

const plain = value => String(value ?? '').replace(/\*\*/g, '').trim();
const letters = value => plain(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clip = value => (typeof value === 'string' ? value.trim().slice(0, MAX_FIELD) : '');

/** A expressão do card (ou o primeiro negrito da frente); vazio quando é para explicar a frase inteira. */
export function explainTarget({expression, front}) {
  const target = plain(expression) || plain(/\*\*([^*]+)\*\*/.exec(String(front ?? ''))?.[1]);
  return letters(target) === letters(front) ? '' : target;
}

export function explainLabel(target) {
  if (!target) return 'Explicar a frase com IA';
  return target.length > MAX_LABEL ? 'Explicar a expressão com IA' : `Explicar “${target}” com IA`;
}

export function buildCardExplainPrompt(target, front, back) {
  const what = target ? 'a expressão' : 'a frase';
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    target ? `Expressão estudada: "${target}"` : '',
    `Frase em inglês: "${plain(front).slice(0, MAX_FIELD)}"`,
    plain(back) ? `Tradução: "${plain(back).slice(0, MAX_FIELD)}"` : '',
    `Explique ${what} em português do Brasil, com palavras simples e frases curtas:`,
    `- "meaning": o que ${what} quer dizer NESTA FRASE, em 1 ou 2 frases;`,
    '- "usage": quando usar, com o tom (formal, neutro, informal) e a construção, se houver, em 1 ou 2 frases;',
    `- "examples": ${MAX_EXAMPLES} frases novas, curtas e naturais em inglês ${target ? 'com a mesma expressão no mesmo sentido, com ela entre ** **' : 'com a mesma estrutura'}, cada uma com a tradução em português;`,
    '- "caution": um erro comum de brasileiros ou uma expressão parecida que confunde, em 1 frase; se não houver nada útil, "".',
    'Vá direto ao ponto: não comece "meaning" com "Nesta frase" nem "caution" com "Cuidado", porque o app já mostra esses rótulos.',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"meaning": "...", "usage": "...", "examples": [{"en": "...", "pt": "..."}], "caution": "..."}'
  ].filter(Boolean).join('\n');
}

/** {meaning, usage, examples, caution} ou null se vier fora do formato ou sem o sentido. */
export function parseCardExplain(text) {
  if (typeof text !== 'string') return null;
  let data;
  try { data = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); } catch { return null; }
  const meaning = clip(data?.meaning);
  if (!meaning) return null;
  const examples = (Array.isArray(data.examples) ? data.examples : [])
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt)})).filter(e => e.en && e.pt).slice(0, MAX_EXAMPLES);
  return {meaning, usage: clip(data.usage), examples, caution: clip(data.caution)};
}
