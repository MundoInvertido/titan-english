// Pedido e leitura da resposta do Gemini para um grifo. Funções puras.
const MAX_FIELD = 300;
const MAX_EXAMPLES = 3;

export function buildTranslationPrompt(expression, context) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão grifada: "${expression}"`,
    `Frase onde ela apareceu: "${context}"`,
    'Traduza a expressão para o português do Brasil NO SENTIDO que ela tem nessa frase (curta, como em um dicionário).',
    `Dê ${MAX_EXAMPLES} exemplos curtos em inglês usando a mesma expressão, cada um com tradução em português.`,
    'Escreva também a pronúncia da expressão em letras brasileiras (por exemplo "ráuf" para rough) e o IPA entre barras.',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"translation": "...", "pronunciation": "...", "ipa": "...", "examples": [{"en": "...", "pt": "..."}]}'
  ].join('\n');
}

const clip = value => (typeof value === 'string' ? value.trim().slice(0, MAX_FIELD) : '');

/** Lê a resposta do Gemini; devolve null se vier fora do formato. */
export function parseTranslation(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  if (!data || typeof data !== 'object') return null;
  const translation = clip(data.translation);
  if (!translation || !Array.isArray(data.examples)) return null;
  const examples = data.examples
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt)}))
    .filter(e => e.en && e.pt)
    .slice(0, MAX_EXAMPLES);
  return examples.length ? {translation, examples, pronunciation: clip(data.pronunciation), ipa: clip(data.ipa)} : null;
}
