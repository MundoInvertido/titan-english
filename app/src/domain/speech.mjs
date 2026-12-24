// Falar a frase do card: nota pela comparação de palavras, WAV e pedido de explicação à IA. Funções puras.
import {PROVIDERS, fail} from './providers.mjs';

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

/** Palavras comparáveis: sem marcação, pontuação e caixa; contrações abertas; 0–20 por extenso. O "'s" fica como está (ambíguo). */
// Reduções da fala rápida contam como a forma escrita.
const REDUCED = {wanna: 'want to', gonna: 'going to', gotta: 'got to', hafta: 'have to', hasta: 'has to', kinda: 'kind of',
  sorta: 'sort of', outta: 'out of', gimme: 'give me', lemme: 'let me', lotta: 'lot of'};

export function normalizeWords(text) {
  return String(text ?? '').replace(/\*\*/g, '').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not').replace(/\blet's\b/g, 'let us')
    .replace(/n't\b/g, ' not').replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have')
    .replace(/'ll\b/g, ' will').replace(/'d\b/g, ' would')
    .replace(/\b(wanna|gonna|gotta|hafta|hasta|kinda|sorta|outta|gimme|lemme|lotta)\b/g, w => REDUCED[w])
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .split(' ')
    .map(w => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean)
    .map(w => (/^\d+$/.test(w) && Number(w) <= 20 ? NUMBERS[Number(w)] : w));
}

/** Índices de `a` e de `b` que entram na maior subsequência comum. */
function lcs(a, b) {
  const t = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const inA = new Set(), inB = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { inA.add(i++); inB.add(j++); }
    else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return {inA, inB};
}

/** Semelhança de letras: 1 − distância de edição ÷ maior tamanho. */
export function wordSimilarity(a, b) {
  const x = String(a ?? ''), y = String(b ?? '');
  if (!x.length && !y.length) return 1;
  let prev = Array.from({length: y.length + 1}, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.round((1 - prev[y.length] / Math.max(x.length, y.length)) * 100) / 100;
}

/** Trecho da palavra `a` à `b` (em qualquer ordem) pronto para a voz: sem pontuação solta nem marcação. */
export function phraseAt(words, a, b) {
  return words.slice(Math.min(a, b), Math.max(a, b) + 1).join(' ')
    .replace(/[—–]/g, ' ').replace(/[^\p{L}\p{N}'’\s.,-]/gu, '').replace(/[.,]+(?=\s|$)/g, '')
    .replace(/(^|\s)['’-]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
}

const NEAR = 0.6;

/** Nota = (certas + ½ quase) ÷ palavras do alvo. `words` traz a palavra como está na frase e o estado
 * `ok`, `near` (quase: "savor" ouvido como "saver") ou `miss`. */
export function compareSpeech(target, heard) {
  const pieces = String(target ?? '').replace(/\*\*/g, '').split(/\s+/).filter(Boolean)
    .map(word => ({word, norm: normalizeWords(word)})).filter(p => p.norm.length);
  const flat = pieces.flatMap(p => p.norm);
  const said = normalizeWords(heard);
  const {inA, inB} = lcs(flat, said);

  // Entre duas palavras certas, pareia cada esperada sem par com a ouvida sem par mais parecida.
  const near = new Map();
  const usedB = new Set(inB);
  const anchorsA = [...inA].sort((p, q) => p - q), anchorsB = [...inB].sort((p, q) => p - q);
  for (let g = 0; g <= anchorsA.length; g++) {
    const a0 = g ? anchorsA[g - 1] + 1 : 0, a1 = g < anchorsA.length ? anchorsA[g] : flat.length;
    const b0 = g ? anchorsB[g - 1] + 1 : 0, b1 = g < anchorsB.length ? anchorsB[g] : said.length;
    for (let i = a0; i < a1; i++) {
      let best = -1, bestSim = 0;
      for (let j = b0; j < b1; j++) {
        if (usedB.has(j)) continue;
        const sim = wordSimilarity(flat[i], said[j]);
        if (sim > bestSim) { best = j; bestSim = sim; }
      }
      if (best >= 0 && bestSim >= NEAR) { near.set(i, said[best]); usedB.add(best); }
    }
  }

  let at = 0;
  const words = pieces.map(p => {
    const idx = p.norm.map((_, k) => at + k);
    at += p.norm.length;
    const status = idx.every(i => inA.has(i)) ? 'ok' : idx.every(i => inA.has(i) || near.has(i)) ? 'near' : 'miss';
    return {word: p.word, ok: status === 'ok', status, heard: idx.filter(i => near.has(i)).map(i => near.get(i)).join(' ')};
  });
  return {
    score: flat.length ? Math.round((100 * (inA.size + near.size / 2)) / flat.length) : 0,
    words,
    extra: said.filter((_, j) => !usedB.has(j))
  };
}

/** Faixa da nota: boa (80+), média (60–79) ou baixa. */
export const scoreBand = score => (score >= 80 ? 'good' : score >= 60 ? 'mid' : 'low');

/** "Quase perfeito": no máximo uma palavra quase e nenhuma errada. */
export const nearlyPerfect = words => !words.some(w => w.status === 'miss') && words.filter(w => w.status === 'near').length <= 1;

/** A alternativa do reconhecedor com a maior nota; empate fica com a primeira. */
export function bestAlternative(target, alternatives) {
  let best = {heard: '', ...compareSpeech(target, '')};
  let first = true;
  for (const heard of alternatives ?? []) {
    const r = {heard, ...compareSpeech(target, heard)};
    if (first || r.score > best.score) best = r;
    first = false;
  }
  return best;
}

/** WAV PCM 16 bits mono. */
export function encodeWav(samples, rate) {
  const bytes = samples.length * 2;
  const out = new Uint8Array(44 + bytes);
  const view = new DataView(out.buffer);
  const text = (at, s) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  text(0, 'RIFF'); view.setUint32(4, 36 + bytes, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, bytes, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, samples[i], true);
  return out;
}

const plain = text => String(text ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

export function buildFeedbackPrompt({sentence, ipa, pron}) {
  return [
    'Você é professor de pronúncia de inglês para um aluno brasileiro.',
    `O áudio anexo é o aluno lendo em voz alta esta frase: "${plain(sentence)}"`,
    ipa ? `IPA da frase: ${ipa}` : '',
    pron ? `Pronúncia em letras do português que o aluno usa:\n${pron}` : '',
    'Compare o que ele falou com a frase. Dê uma nota de 0 a 100 para a pronúncia.',
    'Para cada palavra da frase, na ordem, diga se saiu certa ("ok"), o que soou ("heard") e, se errou, uma dica curta ("tip") de como falar, usando só letras e acentos do português, na mesma notação da pronúncia acima.',
    'Escreva em "summary" um resumo de uma frase, em português do Brasil.',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"score": 0, "words": [{"word": "...", "ok": true, "heard": "...", "tip": "..."}], "summary": "..."}'
  ].filter(Boolean).join('\n');
}

const MAX = 200;
const clip = v => (typeof v === 'string' ? v.trim().slice(0, MAX) : '');

/** Lê a resposta da IA; devolve null se vier fora do formato. */
export function parseFeedback(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  if (!data || typeof data !== 'object') return null;
  const {score, words} = data;
  if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100 || !Array.isArray(words)) return null;
  if (!words.every(w => w && typeof w.word === 'string' && typeof w.ok === 'boolean')) return null;
  return {
    score: Math.round(score),
    words: words.slice(0, 40).map(w => ({word: clip(w.word), ok: w.ok, heard: clip(w.heard), tip: clip(w.tip)})),
    summary: clip(data.summary)
  };
}

/** Pedido à API do Gemini com a chave do usuário (só em cabeçalho) e o áudio WAV em base64. */
export function geminiAudioRequest(config, prompt, wavB64) {
  const key = String(config?.key ?? '').trim();
  if (!key) throw fail('key', 'Cole a chave do Google Gemini em Ajustes.');
  const model = String(config?.model ?? '').trim() || PROVIDERS.find(p => p.id === 'gemini').model;
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    init: {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'x-goog-api-key': key},
      body: JSON.stringify({
        contents: [{parts: [{text: prompt}, {inline_data: {mime_type: 'audio/wav', data: wavB64}}]}],
        generationConfig: {responseMimeType: 'application/json'}
      })
    }
  };
}

export const OPENAI_FEEDBACK_MODEL = 'gpt-audio-mini';
export const OPENAI_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe';
const OPENAI_URL = 'https://api.openai.com/v1';

/** Chave da OpenAI: a da IA de texto; senão a da voz, se ela aponta para a OpenAI. */
export function openaiKey(providers) {
  const text = String(providers?.configs?.openai?.key ?? '').trim();
  if (text) return text;
  const voice = providers?.voice?.configs?.openai ?? {};
  const base = String(voice.baseUrl ?? '').trim().replace(/\/+$/, '');
  return !base || base === OPENAI_URL ? String(voice.key ?? '').trim() : '';
}

/** Pedido de explicação à OpenAI (Chat Completions com áudio de entrada). A chave só vai no cabeçalho. */
export function openaiFeedbackRequest(key, prompt, wavB64, model = OPENAI_FEEDBACK_MODEL) {
  if (!String(key ?? '').trim()) throw fail('key', 'Cole a chave da OpenAI em Ajustes.');
  return {
    url: `${OPENAI_URL}/chat/completions`,
    init: {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Authorization: `Bearer ${String(key).trim()}`},
      body: JSON.stringify({
        model, modalities: ['text'],
        messages: [{role: 'user', content: [{type: 'text', text: prompt}, {type: 'input_audio', input_audio: {data: wavB64, format: 'wav'}}]}]
      })
    }
  };
}

/** Pedido de transcrição ao Gemini (reserva quando a OpenAI não está disponível). */
export function buildTranscribePrompt() {
  return [
    'Transcribe verbatim, in English, exactly what the speaker says in the attached audio.',
    'Do not correct pronunciation or grammar, do not complete missing words, do not add anything.',
    'If you cannot understand a word, leave it out.',
    'Respond ONLY with JSON in this format, with no extra text: {"text": "..."}'
  ].join('\n');
}

/** Lê {"text": "..."}; devolve null fora do formato. */
export function parseTranscript(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  return data && typeof data.text === 'string' ? data.text.trim().slice(0, 500) : null;
}
