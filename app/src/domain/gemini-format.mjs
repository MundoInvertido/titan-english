// Pedido e leitura da resposta do Gemini para um grifo. Funções puras.
const MAX_FIELD = 300;
const MARK = 'marcando entre ** ** a palavra ou expressão em português que corresponde à expressão estudada (por exemplo "É **difícil** de ver")';
const MAX_EXAMPLES = 3;

export function buildTranslationPrompt(expression, context) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão grifada: "${expression}"`,
    `Frase onde ela apareceu: "${context}"`,
    'Traduza a expressão para o português do Brasil NO SENTIDO que ela tem nessa frase (curta, como em um dicionário).',
    `Dê ${MAX_EXAMPLES} exemplos curtos em inglês usando a mesma expressão, cada um com tradução em português da frase inteira, ${MARK}, o IPA da FRASE INTEIRA e ${PRON_RULE}.`,
    `Escreva também a pronúncia da expressão (${PRON_RULE.replace('FRASE INTEIRA', 'EXPRESSÃO')}) e o IPA entre barras.`,
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"translation": "...", "pronunciation": "...", "ipa": "...", "examples": [{"en": "...", "pt": "...", "ipa": "...", "pron": "..."}]}'
  ].join('\n');
}

const PRON_RULE = 'a pronúncia da FRASE INTEIRA como um brasileiro leria em voz alta, usando SOMENTE letras e acentos do português (á é í ó ú â ê ô ã õ ç), sem símbolos do IPA e sem tremas (por exemplo "whatever" vira "uatéver" e "employ" vira "implói"), marcando a sílaba tônica com acento';

/** Pronúncia só com letras e acentos do português; qualquer outra coisa (símbolos do IPA, trema) vira vazio. */
export function cleanPron(value) {
  const v = typeof value === 'string' ? value.trim().slice(0, MAX_FIELD) : '';
  return /^[a-záéíóúâêôãõçà\s.,;:!?'’"()-]+$/i.test(v) ? v : '';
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
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt), pron: cleanPron(e?.pron), ipa: clip(e?.ipa)}))
    .filter(e => e.en && e.pt)
    .slice(0, MAX_EXAMPLES);
  return examples.length ? {translation, examples, pronunciation: cleanPron(data.pronunciation), ipa: clip(data.ipa)} : null;
}

const MORE_MAX = 5;

function readJson(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { const data = JSON.parse(body); return data && typeof data === 'object' ? data : null; } catch { return null; }
}

/** Pedido de mais frases com a mesma expressão, evitando as que já existem. */
export function buildMoreExamplesPrompt(expression, context, existing = []) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão: "${expression}"`,
    `Frase de origem: "${context}"`,
    `Escreva ${MORE_MAX} frases novas, curtas e naturais em inglês, usando a mesma expressão no mesmo sentido, cada uma com tradução em português do Brasil da frase inteira, ${MARK}, o IPA da FRASE INTEIRA e ${PRON_RULE}.`,
    existing.length ? `Não repita estas frases:\n${existing.map(e => `- ${e}`).join('\n')}` : '',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"examples": [{"en": "...", "pt": "...", "ipa": "...", "pron": "..."}]}'
  ].filter(Boolean).join('\n');
}

/** Lista de frases {en, pt} ou null se a resposta vier fora do formato. */
export function parseExamples(text) {
  const data = readJson(text);
  if (!data || !Array.isArray(data.examples)) return null;
  const examples = data.examples.map(e => ({en: clip(e?.en), pt: clip(e?.pt), pron: cleanPron(e?.pron), ipa: clip(e?.ipa)})).filter(e => e.en && e.pt).slice(0, MORE_MAX);
  return examples.length ? examples : null;
}

export function buildPronunciationPrompt(expression) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão: "${expression}"`,
    `Escreva ${PRON_RULE.replace('FRASE INTEIRA', 'EXPRESSÃO')}, e o IPA entre barras.`,
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"pronunciation": "...", "ipa": "..."}'
  ].join('\n');
}

export function parsePronunciation(text) {
  const data = readJson(text);
  if (!data) return null;
  const pronunciation = cleanPron(data.pronunciation);
  const ipa = clip(data.ipa);
  return pronunciation || ipa ? {pronunciation, ipa} : null;
}

/** Pede tradução e pronúncia (da frase inteira) de frases já escritas. */
export function buildAnnotatePrompt(expression, sentences) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão estudada: "${expression}"`,
    `Para cada frase abaixo, na mesma ordem, dê: a tradução da frase inteira em português do Brasil, ${MARK}; o IPA da FRASE INTEIRA; e ${PRON_RULE}.`,
    sentences.map((s, i) => `${i + 1}. ${s}`).join('\n'),
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"items": [{"pt": "...", "ipa": "...", "pron": "..."}]}'
  ].join('\n');
}

/** Uma entrada {pt, pron} por frase, na ordem; null se a resposta vier fora do formato. */
export function parseAnnotations(text, count) {
  const data = readJson(text);
  if (!data || !Array.isArray(data.items) || !data.items.length) return null;
  return Array.from({length: count}, (_, i) => ({pt: clip(data.items[i]?.pt), pron: cleanPron(data.items[i]?.pron), ipa: clip(data.items[i]?.ipa)}));
}
