// Reserva dos vídeos: quando o YouTube não entrega a legenda, o Gemini assiste ao vídeo e transcreve a fala.

export const TRANSCRIBE_PROMPT = `Transcribe the English speech in this video verbatim, word for word, from start to end.
Do not summarize, translate, skip or add anything. Use normal punctuation and capitalization.
Split the speech into short segments of about one sentence each, in order.
Answer only with JSON: {"lines":[{"start":"MM:SS","text":"..."}]} where "start" is the timestamp when the segment begins,
as a string in "MM:SS" format (or "H:MM:SS" past one hour), for example "1:03" for one minute and three seconds.`;

/** "65", 65, "1:05" ou "1:00:02" → segundos; inválido → NaN. */
function seconds(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  if (!/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(s)) return NaN;
  return s.split(':').reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Lê a resposta do Gemini: linhas {start, text} em ordem, ou null se o formato não servir. */
export function parseTranscript(text) {
  const body = String(text ?? '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  let data;
  try { data = JSON.parse(body); } catch { return null; }
  const list = Array.isArray(data) ? data : data?.lines;
  if (!Array.isArray(list)) return null;
  const lines = [];
  for (const item of list) {
    const t = String(item?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const start = seconds(item?.start);
    if (!Number.isFinite(start) || start < 0) return null;
    lines.push({start, text: t});
  }
  if (!lines.length) return null;
  return lines.sort((a, b) => a.start - b.start);
}

/** Vídeos longos vão em trechos de 10 minutos (com poucos quadros, ~20 mil tokens cada). */
export const SEGMENT = 600;

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Pedido de um trecho: só a fala entre `from` e `to`, com tempos contados do começo do vídeo. */
export const segmentPrompt = (from, to) => `${TRANSCRIBE_PROMPT}
Only transcribe the speech between ${clock(from)} and ${clock(to)}. Timestamps are measured from the beginning of the full video, not from ${clock(from)}.`;

/**
 * Põe as linhas de um trecho no tempo do vídeo: se vierem contadas do início do trecho, soma `offset`;
 * o que cai antes do trecho (repetido do anterior) sai.
 */
export function placeSegment(lines, offset) {
  if (!lines.length) return [];
  const shifted = offset > 0 && lines[0].start < offset - 60 ? lines.map(l => ({...l, start: l.start + offset})) : lines;
  return shifted.filter(l => l.start >= offset - 3);
}
