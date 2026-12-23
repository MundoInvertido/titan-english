import {askGemini, type Translation} from './gemini';
import {buildTranslationPrompt, parseTranslation, buildGeneratePrompt, parseGenerate, buildTipsPrompt, parseTips} from '../domain/gemini-format.mjs';
import {buildPolishPrompt, parsePolish} from '../domain/video-text.mjs';
import {buildExplainPrompt, parseExplain, buildPointsPrompt, parsePoints, buildWritingPrompt, parseWriting} from '../domain/lesson-ai.mjs';
import {buildDifferencePrompt, buildEntryPrompt, buildSensePrompt, parseEntry, parseSense} from '../domain/entry-ai.mjs';
import {buildQuestionPrompt, parseQuestion, buildCorrectionPrompt, parseCorrection} from '../domain/answer.mjs';
import {buildCardExplainPrompt, parseCardExplain} from '../domain/explain.mjs';
import type {Explanation} from './cards';
import type {Entry, EntryCategory, Point, Sense} from './lessons';
import {chatComplete, fail, initialOrder, runChain} from '../domain/providers.mjs';
import {today} from '../domain/voice.mjs';
import type {ProviderConfig, ProvidersDoc} from './providers';

/** Um provedor só (usado pelo Testar e por cada tentativa da lista). */
export const askWith = (id: string, config: ProviderConfig, prompt: string): Promise<string> =>
  id === 'firebase' ? askGemini(prompt) : chatComplete(id, config, prompt);

// Provedores sem cota ficam de lado até o dia mudar; só nesta sessão.
const state = {exhausted: new Map<string, string>(), notices: [] as string[]};
export const lastLlmNotice = (): string => state.notices.at(-1) ?? '';

/** Pede e lê a resposta, tentando a lista em ordem: cota, falha ou formato inesperado passam ao próximo. */
async function ask<T>(prompt: string, parse: (text: string) => T | null, providers: ProvidersDoc): Promise<T> {
  const {value} = await runChain(initialOrder(providers), providers.configs, async (id: string) => {
    const parsed = parse(await askWith(id, providers.configs[id] ?? {}, prompt));
    if (!parsed) throw fail('other', 'A IA respondeu em um formato inesperado. Tente de novo ou troque o modelo.');
    return parsed;
  }, state, today(Date.now()));
  return value as T;
}

/** Sentido no contexto, exemplos e pronúncia. */
export const translateWithLlm = (expression: string, context: string, providers: ProvidersDoc): Promise<Translation> =>
  ask(buildTranslationPrompt(expression, context), t => parseTranslation(t) as Translation | null, providers);

export interface Generated { items: {pt: string; pron: string; ipa: string; notes: string}[]; examples: {en: string; pt: string; pron: string; ipa: string; notes: string}[] }

/** Um pedido: completa as frases dadas e cria `newCount` frases novas (até 5), cada uma com tradução marcada, IPA, pronúncia e dicas. */
export const generateWithLlm = (expression: string, context: string, sentences: string[], newCount: number, providers: ProvidersDoc): Promise<Generated> =>
  ask(buildGeneratePrompt(expression, context, sentences, newCount), t => parseGenerate(t, sentences.length) as Generated | null, providers);

export interface Tips { notes: string; pron: string; ipa: string }

/** Dicas de pronúncia (e pronúncia e IPA) para um card que já existe. */
export const tipsWithLlm = (front: string, back: string, providers: ProvidersDoc): Promise<Tips> =>
  ask(buildTipsPrompt(front, back), t => parseTips(t) as Tips | null, providers);

/** Explica em português a expressão do card (ou a frase, com `target` vazio). */
export const explainCardWithLlm = (target: string, front: string, back: string, providers: ProvidersDoc): Promise<Explanation> =>
  ask(buildCardExplainPrompt(target, front, back), t => parseCardExplain(t) as Explanation | null, providers);

export interface CaptionLine { start: number; text: string }
export interface PolishedSentence { line: number; text: string }

/** Pontua e divide um pedaço da legenda (a conferência das palavras fica com quem chama). */
export const polishWithLlm = (chunk: {from: number; lines: CaptionLine[]}, providers: ProvidersDoc): Promise<PolishedSentence[][]> =>
  ask(buildPolishPrompt(chunk), t => parsePolish(t) as PolishedSentence[][] | null, providers);

/** Explicação em português de uma lição da trilha (o texto do livro está em inglês). */
export const explainLessonWithLlm = (title: string, markdown: string, providers: ProvidersDoc): Promise<string> =>
  ask(buildExplainPrompt(title, markdown), t => parseExplain(t), providers);

/** Pontos de lição achados num trecho (a conferência contra o texto fica com quem chama: validatePoints). */
export const lessonPointsWithLlm = (paragraphs: string[], trail: {id: string; title: string}[], providers: ProvidersDoc): Promise<Omit<Point, 'para'>[]> =>
  ask(buildPointsPrompt(paragraphs, trail), t => parsePoints(t) as Omit<Point, 'para'>[] | null, providers);

export type ParsedEntry = Pick<Entry, 'answer' | 'pt' | 'senses' | 'similar'> & {used: (number | null)[]};

/** Lição de uma expressão. `used`: o sentido de cada frase dada. */
export const entryWithLlm = (phrase: string, category: EntryCategory, sentences: string[], providers: ProvidersDoc): Promise<ParsedEntry> =>
  ask(buildEntryPrompt(phrase, category, sentences), t => parseEntry(t) as ParsedEntry | null, providers);

export const differenceWithLlm = (a: string, b: string, providers: ProvidersDoc): Promise<ParsedEntry> =>
  ask(buildDifferencePrompt(a, b), t => { const e = parseEntry(t) as ParsedEntry | null; return e?.senses.length === 2 ? e : null; }, providers);

/** Em qual dos sentidos da lição a expressão aparece na frase. */
export const senseWithLlm = (phrase: string, senses: Sense[], sentence: string, providers: ProvidersDoc): Promise<{sense: number | null}> =>
  ask(buildSensePrompt(phrase, senses, sentence), t => parseSense(t, senses.length) as {sense: number | null} | null, providers);

export interface WritingCheck { correct: boolean; corrected: string; explanation: string }
export interface WritingTask { task: 'translate' | 'free'; pt?: string; reference?: string; topic?: string; answer: string }

/** Correção de uma resposta escrita na prática da lição. */
export const correctWritingWithLlm = (input: WritingTask, providers: ProvidersDoc): Promise<WritingCheck> =>
  ask(buildWritingPrompt(input), t => parseWriting(t) as WritingCheck | null, providers);

export interface AnswerChange { from: string; to: string; why: string }
export interface Correction { ok: boolean; natural: string; changes: AnswerChange[]; pt: string; ipa: string; pron: string }

/** Responder: uma pergunta sobre o trecho que o usuário acabou de ouvir (vídeo) ou de ler (texto). */
export const questionWithLlm = (context: string, title: string, providers: ProvidersDoc, kind: 'video' | 'text' = 'video'): Promise<{en: string; pt: string}> =>
  ask(buildQuestionPrompt(context, title, kind), t => parseQuestion(t) as {en: string; pt: string} | null, providers);

/** Responder: como um nativo diria a resposta, o que mudou, tradução, IPA e pronúncia. */
export const correctAnswerWithLlm = (input: {question: string; answer: string; intent?: string; title: string; kind?: 'video' | 'text'}, providers: ProvidersDoc): Promise<Correction> =>
  ask(buildCorrectionPrompt(input), t => parseCorrection(t) as Correction | null, providers);
