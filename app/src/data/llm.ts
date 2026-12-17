import {askGemini, type Translation} from './gemini';
import {buildTranslationPrompt, parseTranslation, buildGeneratePrompt, parseGenerate} from '../domain/gemini-format.mjs';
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

export interface Generated { items: {pt: string; pron: string; ipa: string}[]; examples: {en: string; pt: string; pron: string; ipa: string}[] }

/** Um pedido: completa as frases dadas e cria `newCount` frases novas (até 5), cada uma com tradução marcada, IPA e pronúncia. */
export const generateWithLlm = (expression: string, context: string, sentences: string[], newCount: number, providers: ProvidersDoc): Promise<Generated> =>
  ask(buildGeneratePrompt(expression, context, sentences, newCount), t => parseGenerate(t, sentences.length) as Generated | null, providers);
