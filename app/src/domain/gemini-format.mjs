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

/** Um pedido só: completa as frases dadas (tradução marcada, IPA, pronúncia) e escreve `newCount` frases novas. */
export function buildGeneratePrompt(expression, context, sentences, newCount) {
  const n = Math.min(Math.max(0, newCount | 0), MORE_MAX);
  const format = [sentences.length ? '"items": [{"pt": "...", "ipa": "...", "pron": "..."}]' : '', n ? '"examples": [{"en": "...", "pt": "...", "ipa": "...", "pron": "..."}]' : ''].filter(Boolean).join(', ');
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão estudada: "${expression}"`,
    `Frase de origem: "${String(context ?? '').slice(0, 600)}"`,
    sentences.length ? `Para cada frase abaixo, na mesma ordem, dê em "items": a tradução da frase inteira em português do Brasil, ${MARK}; o IPA da FRASE INTEIRA; e ${PRON_RULE}.\n${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
    n ? `Escreva também, em "examples", ${n} frases novas, curtas e naturais em inglês, usando a mesma expressão no mesmo sentido, cada uma com tradução em português do Brasil da frase inteira, ${MARK}, o IPA da FRASE INTEIRA e ${PRON_RULE}.` : '',
    n && sentences.length ? 'Não repita as frases acima.' : '',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    `{${format}}`
  ].filter(Boolean).join('\n');
}

/** {items (uma por frase dada, na ordem), examples (até 5)} ou null se vier fora do formato ou vazio. */
export function parseGenerate(text, count) {
  const data = readJson(text);
  if (!data) return null;
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = Array.from({length: count}, (_, i) => ({pt: clip(rawItems[i]?.pt), pron: cleanPron(rawItems[i]?.pron), ipa: clip(rawItems[i]?.ipa)}));
  const examples = (Array.isArray(data.examples) ? data.examples : [])
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt), pron: cleanPron(e?.pron), ipa: clip(e?.ipa)}))
    .filter(e => e.en && e.pt).slice(0, MORE_MAX);
  const useful = items.some(i => i.pt || i.pron || i.ipa) || examples.length;
  return useful ? {items, examples} : null;
}
