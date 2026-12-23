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
    `Dê ${MAX_EXAMPLES} exemplos curtos em inglês usando a mesma expressão, cada um com tradução em português da frase inteira, ${MARK}, o IPA da FRASE INTEIRA EM INGLÊS (nunca da tradução) e ${PRON_RULE}.`,
    `Escreva também a pronúncia da expressão (${PRON_RULE.replace('FRASE INTEIRA', 'EXPRESSÃO')}) e o IPA da expressão em inglês entre barras.`,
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

/** IPA do inglês; com sons que só existem no português (ɐ, ʁ, vogal nasal, ɲ, ʎ) é IPA da tradução e vira vazio. */
export function cleanIpa(value) {
  const v = clip(value);
  return /[ɐʁ\u0303ɲʎ]/.test(v) ? '' : v;
}

const MAX_NOTES = 600;
const NOTES_RULE = 'dicas de pronúncia em português (de 1 a 3 linhas curtas, separadas por \\n) sobre os sons dessa frase que mais confundem um brasileiro, no formato "palavra" soa como _pronúncia_ seguido de uma explicação curta, com a pronúncia entre _ _ usando só letras e acentos do português (por exemplo: "dessert" tem o "de" como em "di", e "sert" soa como _zârt_.)';

/** Dicas: texto livre, até 3 linhas, sem linhas vazias. */
export function cleanNotes(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\r/g, '').split('\n').map(l => l.trim().replace(/^[-*•]\s+/, '')).filter(Boolean).slice(0, 3).join('\n').slice(0, MAX_NOTES);
}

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
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt), pron: cleanPron(e?.pron), ipa: cleanIpa(e?.ipa)}))
    .filter(e => e.en && e.pt)
    .slice(0, MAX_EXAMPLES);
  return examples.length ? {translation, examples, pronunciation: cleanPron(data.pronunciation), ipa: cleanIpa(data.ipa)} : null;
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
    `Escreva ${PRON_RULE.replace('FRASE INTEIRA', 'EXPRESSÃO')}, e o IPA da expressão em inglês entre barras.`,
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"pronunciation": "...", "ipa": "..."}'
  ].join('\n');
}

export function parsePronunciation(text) {
  const data = readJson(text);
  if (!data) return null;
  const pronunciation = cleanPron(data.pronunciation);
  const ipa = cleanIpa(data.ipa);
  return pronunciation || ipa ? {pronunciation, ipa} : null;
}

/**
 * Um pedido só: completa as frases dadas (tradução marcada, IPA, pronúncia, dicas) e escreve `newCount` frases novas.
 * @param {{title: string, note: string} | null} [clue] livro e anotação, quando a frase de origem não basta
 */
export function buildGeneratePrompt(expression, context, sentences, newCount, clue = null) {
  const n = Math.min(Math.max(0, newCount | 0), MORE_MAX);
  const format = [sentences.length ? '"items": [{"pt": "...", "ipa": "...", "pron": "...", "notes": "..."}]' : '', n ? '"examples": [{"en": "...", "pt": "...", "ipa": "...", "pron": "...", "notes": "..."}]' : ''].filter(Boolean).join(', ');
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Expressão estudada: "${expression}"`,
    context ? `Frase de origem: "${String(context).slice(0, 600)}"` : '',
    clue ? `A expressão foi grifada no livro "${clue.title}". Use o sentido mais provável nesse livro.` : '',
    clue?.note ? `Anotação do estudante sobre o sentido (siga-a, se fizer sentido para a expressão): "${clue.note.slice(0, 300)}"` : '',
    sentences.length ? `Para cada frase abaixo, na mesma ordem, dê em "items": a tradução da frase inteira em português do Brasil, ${MARK}; o IPA da FRASE INTEIRA EM INGLÊS (nunca da tradução); ${PRON_RULE}; e, em "notes", ${NOTES_RULE}.\n${sentences.map((s, i) => `${i + 1}. ${s}`).join('\n')}` : '',
    n ? `Escreva também, em "examples", ${n} frases novas, curtas e naturais em inglês, usando a mesma expressão no mesmo sentido, cada uma com tradução em português do Brasil da frase inteira, ${MARK}, o IPA da FRASE INTEIRA EM INGLÊS (nunca da tradução), ${PRON_RULE} e, em "notes", ${NOTES_RULE}.` : '',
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
  const items = Array.from({length: count}, (_, i) => ({pt: clip(rawItems[i]?.pt), pron: cleanPron(rawItems[i]?.pron), ipa: cleanIpa(rawItems[i]?.ipa), notes: cleanNotes(rawItems[i]?.notes)}));
  const examples = (Array.isArray(data.examples) ? data.examples : [])
    .map(e => ({en: clip(e?.en), pt: clip(e?.pt), pron: cleanPron(e?.pron), ipa: cleanIpa(e?.ipa), notes: cleanNotes(e?.notes)}))
    .filter(e => e.en && e.pt).slice(0, MORE_MAX);
  const useful = items.some(i => i.pt || i.pron || i.ipa || i.notes) || examples.length;
  return useful ? {items, examples} : null;
}

const MAX_PASSAGE = 4000;

/** Citação de um livro: só a tradução do trecho inteiro. */
export function buildPassagePrompt(text, title) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Traduza para o português do Brasil, por inteiro e com naturalidade, este trecho do livro "${title}":`,
    text.slice(0, MAX_PASSAGE),
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"pt": "..."}'
  ].join('\n');
}

export function parsePassage(text) {
  const pt = readJson(text)?.pt;
  return typeof pt === 'string' && pt.trim() ? {pt: pt.trim().slice(0, MAX_PASSAGE)} : null;
}

/** Dicas (e pronúncia e IPA, se faltarem) para um card que já existe. */
export function buildTipsPrompt(front, back) {
  const en = String(front ?? '').replace(/\*\*/g, '').slice(0, 600);
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Frase em inglês: "${en}"`,
    back ? `Tradução: "${String(back).replace(/\*\*/g, '').slice(0, 600)}"` : '',
    `Escreva, em "notes", ${NOTES_RULE}.`,
    `Escreva também, em "pron", ${PRON_RULE}; e, em "ipa", o IPA da FRASE INTEIRA EM INGLÊS (nunca da tradução) entre barras.`,
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"notes": "...", "pron": "...", "ipa": "..."}'
  ].filter(Boolean).join('\n');
}

/** {notes, pron, ipa} ou null se vier sem dicas. */
export function parseTips(text) {
  const data = readJson(text);
  const notes = cleanNotes(data?.notes);
  return notes ? {notes, pron: cleanPron(data.pron), ipa: cleanIpa(data.ipa)} : null;
}
