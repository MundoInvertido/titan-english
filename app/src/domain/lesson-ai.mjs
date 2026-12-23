// Pedidos à IA do módulo Lessons e conferência das respostas. Funções puras.
import {sentenceRange} from './video-text.mjs';
import {splitSentences} from './sentences.mjs';

const KINDS = ['grammar', 'phrasal', 'expression', 'pronunciation'];
const MAX_POINTS = 12;

export function readJson(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { const data = JSON.parse(body); return data && typeof data === 'object' ? data : null; } catch { return null; }
}

export function buildExplainPrompt(title, markdown) {
  return [
    'Você ajuda um brasileiro a estudar inglês.',
    `Abaixo está uma lição de gramática em inglês chamada "${title}".`,
    'Explique a lição em português do Brasil, em até 250 palavras: a regra principal, quando usar e os erros mais comuns de brasileiros.',
    'Mantenha os exemplos em inglês (pode traduzir entre parênteses). Use parágrafos curtos e listas com "- ". Não use tabelas.',
    'Responda só com a explicação, sem introdução.',
    '---',
    markdown.slice(0, 12000)
  ].join('\n');
}

export function parseExplain(text) {
  if (typeof text !== 'string') return null;
  const t = text.trim().replace(/^```(?:markdown)?\s*/i, '').replace(/\s*```$/, '').trim();
  return t ? t.slice(0, 4000) : null;
}

export function buildPointsPrompt(paragraphs, trail) {
  return [
    'Você ajuda um brasileiro a estudar inglês a partir de um texto que ele está lendo.',
    `Encontre no texto até ${MAX_POINTS} pontos que valem uma lição: estruturas de gramática (tempos verbais, modais, condicionais, voz passiva…), phrasal verbs, expressões idiomáticas ou fixas e fenômenos de pronúncia (sons ligados, reduções).`,
    'Para cada ponto:',
    '- "sentence": a frase do texto onde ele aparece, COPIADA EXATAMENTE, letra por letra;',
    '- "target": o trecho exato dessa frase que mostra o ponto;',
    '- "kind": "grammar", "phrasal", "expression" ou "pronunciation";',
    '- "title": nome curto do ponto em inglês (ex.: "Present perfect", "give up");',
    '- "explanation": explicação em português do Brasil, em 2 a 4 frases, dizendo o sentido e quando usar;',
    '- "pattern": a fórmula, se houver (ex.: "have/has + particípio"), senão "";',
    '- "trailId": o id da lição da lista abaixo que trata do mesmo assunto, ou "" se nenhuma servir.',
    'Lições disponíveis (id: título):',
    ...trail.map(t => `${t.id}: ${t.title}`),
    'Responda SOMENTE com JSON neste formato, sem texto extra:',
    '{"points": [{"kind": "...", "title": "...", "sentence": "...", "target": "...", "explanation": "...", "pattern": "...", "trailId": "..."}]}',
    'Texto:',
    paragraphs.join('\n\n')
  ].join('\n');
}

const str = v => (typeof v === 'string' ? v.trim() : '');

export function parsePoints(text) {
  const data = readJson(text);
  if (!data || !Array.isArray(data.points)) return null;
  return data.points
    .map(p => ({
      kind: KINDS.includes(p?.kind) ? p.kind : 'expression',
      title: str(p?.title).slice(0, 120), sentence: str(p?.sentence), target: str(p?.target),
      explanation: str(p?.explanation).slice(0, 1200), pattern: str(p?.pattern).slice(0, 200), trailId: str(p?.trailId)
    }))
    .filter(p => p.sentence && p.target && p.title);
}

// Normaliza (minúsculas, aspas retas, espaços simples) guardando onde cada letra estava no original.
function normMap(s) {
  let out = '';
  const map = [];
  let space = false;
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (/\s/.test(c)) { if (space || out === '') continue; space = true; out += ' '; map.push(i); continue; }
    space = false;
    if (/[’‘`´]/.test(c)) c = "'";
    else if (/[“”]/.test(c)) c = '"';
    out += c.toLowerCase();
    map.push(i);
  }
  return {out, map};
}

/** Onde `needle` está em `hay`, sem diferença de maiúsculas, aspas e espaços; devolve o trecho original ou null. */
export function locate(hay, needle) {
  const h = normMap(hay);
  const n = normMap(needle).out.trim();
  if (!n) return null;
  const at = h.out.indexOf(n);
  if (at < 0) return null;
  return hay.slice(h.map[at], h.map[at + n.length - 1] + 1);
}

/** Só ficam os pontos cuja frase existe no texto e cujo alvo está na frase. */
export function validatePoints(points, paragraphs, trailIds) {
  const seen = new Set();
  const out = [];
  for (const p of points) {
    let para = -1, sentence = null;
    for (let i = 0; i < paragraphs.length && sentence === null; i++) {
      sentence = locate(paragraphs[i], p.sentence);
      if (sentence !== null) para = i;
    }
    if (sentence === null) continue;
    const target = locate(sentence, p.target);
    if (target === null) continue;
    const key = `${sentence}\u0000${target}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const v = {...p, sentence, target, para};
    v.trailId = p.trailId && trailIds.has(p.trailId) ? p.trailId : undefined;
    if (!v.trailId) delete v.trailId;
    if (!v.pattern) delete v.pattern;
    out.push(v);
  }
  return out;
}

/** Lacuna automática: a frase com o alvo escondido. */
export function blankExercise({sentence, target}) {
  const i = sentence.toLowerCase().indexOf(target.toLowerCase());
  const prompt = i < 0 ? sentence : sentence.slice(0, i) + '___' + sentence.slice(i + target.length);
  return {type: 'fill', prompt, answer: i < 0 ? target : sentence.slice(i, i + target.length), speak: sentence};
}

/** Posição da frase no parágrafo (offset) e, em texto de vídeo com tempos, o trecho dela (t, end). */
export function placePoint(point, paragraph, times, part) {
  const offset = paragraph.indexOf(point.sentence);
  if (offset < 0) return {...point};
  const out = {...point, offset};
  const i = splitSentences(paragraph).findIndex(s => offset < s.end);
  const r = i < 0 ? null : sentenceRange(times, part, point.para, i);
  if (r) { out.t = r.start; out.end = r.end; }
  return out;
}

/** Roda as tarefas com no máximo `limit` ao mesmo tempo; devolve {ok, value} ou {ok:false, error} na ordem. */
export async function runPool(jobs, limit) {
  const out = new Array(jobs.length);
  let next = 0;
  async function worker() {
    while (next < jobs.length) {
      const i = next++;
      try { out[i] = {ok: true, value: await jobs[i]()}; }
      catch (error) { out[i] = {ok: false, error}; }
    }
  }
  await Promise.all(Array.from({length: Math.min(limit, jobs.length)}, worker));
  return out;
}

/**
 * Pede à IA para corrigir uma resposta escrita: tradução do português ou frase livre sobre um tema.
 * @param {{task: string, pt?: string, reference?: string, topic?: string, answer: string}} input
 */
export function buildWritingPrompt({task, pt, reference, topic, answer}) {
  const what = task === 'translate'
    ? [`Tarefa: traduzir para o inglês a frase "${pt}".`, `Uma tradução de referência é "${reference}"; aceite outras traduções naturais e corretas com o mesmo sentido.`]
    : [`Tarefa: escrever uma frase própria em inglês usando: ${topic}.`, 'A frase está certa se for inglês correto e natural e usar o tema pedido.'];
  return [
    'Você corrige o inglês de um brasileiro que está estudando.',
    ...what,
    `Resposta do aluno: "${answer}"`,
    'Responda só com JSON: {"correct": true|false, "corrected": "a resposta corrigida (ou a mesma, se estiver certa)", "explanation": "em português do Brasil, falando direto com a pessoa (você), no máximo 60 palavras, dizendo o que mudou e por quê"}.',
    'Erros só de pontuação ou maiúscula não tornam a resposta errada.'
  ].join('\n');
}

export function parseWriting(text) {
  const d = readJson(text);
  if (!d || typeof d.correct !== 'boolean' || typeof d.corrected !== 'string' || !d.corrected.trim()) return null;
  return {correct: d.correct, corrected: d.corrected.trim(), explanation: typeof d.explanation === 'string' ? d.explanation.trim() : ''};
}
