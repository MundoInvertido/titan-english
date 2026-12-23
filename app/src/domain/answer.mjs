// Responder ao vídeo: paradas nas perguntas, trecho de contexto, pedidos à IA e card (puro, testável).
import {splitSentences} from './sentences.mjs';
import {cleanIpa, cleanPron} from './gemini-format.mjs';
import {bookSource, cardId, withSlashes} from './prepare.mjs';

const isQuestion = s => /\?[\s"')\]”’]*$/.test(s);

/** Tempo da primeira frase depois de (part, para, index), atravessando parágrafos e partes; null no fim. */
function nextStart(times, part, para, index) {
  const list = times[part]?.[para]?.t;
  if (list && list[index + 1] !== undefined) return list[index + 1];
  for (let pt = part; pt < times.length; pt++) {
    const paras = times[pt] || [];
    for (let p = pt === part ? para + 1 : 0; p < paras.length; p++) {
      const first = paras[p]?.t?.[0];
      if (first !== undefined) return first;
    }
  }
  return null;
}

/**
 * Frases com tempo que passam no filtro `keep`, com o fim (início da frase seguinte, ou 4 s depois).
 * @param {string[][]} parts
 * @param {({t: number[]}[] | null)[]} times
 * @param {(text: string) => boolean} keep
 * @returns {{part: number, para: number, index: number, text: string, start: number, end: number}[]}
 */
export function sentenceStops(parts, times, keep) {
  const out = [];
  (parts || []).forEach((paras, part) => {
    if (!times?.[part]) return;
    (paras || []).forEach((paragraph, para) => {
      const list = times[part][para]?.t;
      if (!list) return;
      splitSentences(paragraph).forEach((s, index) => {
        const start = list[index];
        if (start === undefined || !keep(s.text)) return;
        out.push({part, para, index, text: s.text, start, end: nextStart(times, part, para, index) ?? start + 4});
      });
    });
  });
  return out;
}

/** Frases terminadas em "?" que têm tempo. */
export const questionStops = (parts, times) => sentenceStops(parts, times, isQuestion);

/** No modo "Em cada frase", frases mais curtas que isto não param o vídeo ("Yes.", "Amen."). */
export const MIN_REPEAT_WORDS = 4;
export const wordCount = s => (s.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) || []).length;

/** Paradas do modo escolhido: só perguntas, ou toda frase com MIN_REPEAT_WORDS+ palavras. */
export function stopsFor(parts, times, mode) {
  return mode === 'every' ? sentenceStops(parts, times, s => wordCount(s) >= MIN_REPEAT_WORDS) : questionStops(parts, times);
}

/** Modo salvo em localStorage; o valor antigo "on" (chave Parar nas perguntas) vale "questions". */
export function readStopMode(raw) {
  return raw === 'on' || raw === 'questions' ? 'questions' : raw === 'every' ? 'every' : 'off';
}

export const stopKey = s => `${s.part}:${s.para}:${s.index}`;

/** Maior salto entre dois tempos do player que ainda conta como reprodução (mais que isso foi um pulo). */
const MAX_STEP = 1.5;

/** A pergunta cujo fim o vídeo acabou de cruzar tocando (não num pulo), ainda não respondida nesta sessão. */
export function dueStop(stops, prevSec, nowSec, done) {
  if (!(nowSec > prevSec) || nowSec - prevSec > MAX_STEP) return null;
  return stops.find(s => prevSec < s.end && s.end <= nowSec && !done.has(stopKey(s))) ?? null;
}

/**
 * A primeira parada depois da frase `from`, na ordem do texto; null se não houver. Pula as que terminam junto com ela
 * (tempos iguais na legenda), que não teriam nada para tocar.
 * @param {{part: number, para: number, index: number, text: string, start: number, end: number}[]} stops
 * @param {{part: number, para: number, index: number, end: number}} from
 */
export function nextStop(stops, from) {
  return stops.find(s => (s.part - from.part || s.para - from.para || s.index - from.index) > 0 && s.end > from.end) ?? null;
}

/** A frase e até `n` frases anteriores do mesmo trecho (parte), para a IA criar a pergunta. */
export function contextBefore(parts, part, para, index, n = 6) {
  const sentences = [];
  (parts?.[part] || []).slice(0, para + 1).forEach((paragraph, p) => {
    const list = splitSentences(paragraph).map(s => s.text);
    sentences.push(...(p === para ? list.slice(0, index + 1) : list));
  });
  return sentences.slice(-(n + 1)).join(' ');
}

function readJson(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { const data = JSON.parse(body); return data && typeof data === 'object' ? data : null; } catch { return null; }
}

const str = (v, max = 400) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Pedido: uma pergunta curta sobre o trecho que o usuário acabou de ouvir (vídeo) ou de ler (`kind` = 'text'). */
export function buildQuestionPrompt(context, title, kind = 'video') {
  const text = kind === 'text';
  return [
    `Você ajuda um brasileiro (nível intermediário) a praticar inglês falando sobre ${text ? 'um texto que ele está lendo' : 'um vídeo que ele está assistindo'}.`,
    `O ${text ? 'texto' : 'vídeo'} se chama "${title}". Este é o trecho que ele acabou de ${text ? 'ler' : 'ouvir'}:`,
    context,
    '---',
    `Crie UMA pergunta curta em inglês, dirigida ao ${text ? 'leitor' : 'espectador'}, que o faça produzir uma ou duas frases: pode pedir a opinião dele, um resumo do que foi dito ou como aquilo se aplica à vida dele. Use inglês simples e natural.`,
    'Responda SOMENTE com JSON neste formato, sem texto extra: {"en": "pergunta em inglês terminando com ?", "pt": "tradução em português do Brasil"}'
  ].join('\n');
}

export function parseQuestion(text) {
  const data = readJson(text);
  const en = str(data?.en, 200);
  if (!en.endsWith('?')) return null;
  return {en, pt: str(data?.pt, 300)};
}

/** Pedido: como um nativo diria a resposta do usuário, o que mudou e o necessário para o card. */
export function buildCorrectionPrompt({question, answer, intent = '', title, kind = 'video'}) {
  return [
    'Você é um professor nativo de inglês americano ajudando um brasileiro a falar de forma natural.',
    `Ele está ${kind === 'text' ? 'lendo o texto' : 'assistindo ao vídeo'} "${title}" e respondeu, em inglês, a esta pergunta: "${question}"`,
    `Resposta dele: "${answer}"`,
    ...(intent.trim() ? [`O que ele queria dizer (português do usuário): "${intent.trim()}"`] : []),
    'Se a resposta já soa natural e correta, responda "ok": true, "natural" igual à resposta e "changes" vazio. Não corrija só por estilo.',
    'Senão, "ok": false e "natural" com a frase que um nativo americano diria, mantendo a ideia dele (e o que ele queria dizer, se veio).',
    '"changes": até 4 itens {"from": trecho dele, "to": trecho certo, "why": motivo em português do Brasil, uma linha curta}.',
    '"pt": tradução da frase natural para o português do Brasil. "ipa": IPA da frase natural inteira.',
    '"pron": a pronúncia da frase natural inteira como um brasileiro leria em voz alta, usando SOMENTE letras e acentos do português, sem símbolos do IPA.',
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"ok": false, "natural": "...", "changes": [{"from": "...", "to": "...", "why": "..."}], "pt": "...", "ipa": "...", "pron": "..."}'
  ].join('\n');
}

export function parseCorrection(text) {
  const data = readJson(text);
  const natural = str(data?.natural);
  if (!natural) return null;
  const changes = (Array.isArray(data.changes) ? data.changes : [])
    .map(c => ({from: str(c?.from, 200), to: str(c?.to, 200), why: str(c?.why, 300)}))
    .filter(c => c.to || c.why)
    .slice(0, 4);
  return {ok: data.ok === true, natural, changes, pt: str(data.pt), ipa: cleanIpa(data.ipa), pron: cleanPron(data.pron)};
}

const bare = w => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

/** Palavras da frase natural; `changed` nas que não estão na maior subsequência comum com a resposta. */
export function changedWords(mine, natural) {
  const a = String(mine).split(/\s+/).filter(Boolean).map(bare);
  const words = String(natural).split(/\s+/).filter(Boolean);
  const b = words.map(bare);
  const L = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const kept = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] && a[i] === b[j]) { kept.add(j); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) i++;
    else j++;
  }
  return words.map((word, j) => ({word, changed: !kept.has(j)}));
}

/**
 * Card da resposta corrigida (formato de data/cards.ts), com ou sem vídeo. Id estável: criar de novo não duplica.
 * @param {{textId: string, title: string, deckId: string, question: string, answer: string, correction: any, video?: {id: string, t: number}, now: number}} input
 */
export function buildAnswerCard({textId, title, deckId, question, answer, correction, video, chapter, now}) {
  return {
    id: cardId(`ans-${textId}`, correction.natural), expression: null,
    front: correction.natural, back: correction.pt, pronunciation: correction.pron, ipa: withSlashes(correction.ipa),
    notes: `Pergunta: ${question}\nVocê disse: ${answer}`, source: chapter !== undefined ? bookSource(title, chapter) : `${video ? 'Responder' : 'Texto'}: ${title}`,
    deckId, audio: false, audioPending: true, deleted: false, createdAt: now, updatedAt: now,
    ...(video ? {video: {id: video.id, t: video.t}} : {})
  };
}

/**
 * Ouvir de novo: pausa ao chegar no fim do trecho, mas só depois de ver o vídeo dentro dele (logo depois do pulo,
 * o player ainda pode informar o tempo antigo, que já passou do fim).
 * @param {{start: number, end: number, armed: boolean}} state
 * @param {number} sec
 */
export function replayTick(state, sec) {
  const armed = state.armed || (sec >= state.start - 0.5 && sec < state.end);
  return {state: {...state, armed}, done: armed && sec >= state.end};
}
