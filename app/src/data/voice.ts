import {getAI, getGenerativeModel, GoogleAIBackend, ResponseModality} from 'firebase/ai';
import {deleteField, doc, runTransaction, writeBatch} from 'firebase/firestore';
import {app, db} from '../firebase';
import {audioDoc, cardsCol} from './cards';
import {acked} from './texts';
import type {ProvidersDoc} from './providers';
import {VOICE_PROVIDERS, classifyStatus, pcmFrom, speechRequest, voiceName} from '../domain/voice.mjs';

export type Outcome = 'quota' | 'key' | 'provider' | 'bad-audio' | 'other';
export interface VoiceConfig {key?: string; baseUrl?: string; model?: string; voice?: string; instructions?: string}

/** Erro com o tipo de resultado da fila. A mensagem é nossa: nunca repete o que o servidor disse (pode conter a chave). */
export class VoiceError extends Error {
  constructor(public outcome: Outcome, message: string) { super(message); }
}

const label = (id: string) => VOICE_PROVIDERS.find(p => p.id === id)?.label ?? id;

/** Configuração efetiva: a de voz, com a chave do provedor de texto quando a de voz está vazia (gemini e openai). */
export function voiceConfig(providers: ProvidersDoc, id: string): VoiceConfig {
  const own = providers.voice?.configs[id] ?? {};
  const textKey = id === 'gemini' || id === 'openai' ? providers.configs[id]?.key : undefined;
  return {...own, key: own.key?.trim() || textKey || ''};
}

export async function encodeMp3(samples: Int16Array, rate: number): Promise<Uint8Array> {
  const {Mp3Encoder} = await import('@breezystack/lamejs');
  const encoder = new Mp3Encoder(1, rate, 48);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < samples.length; i += 1152) chunks.push(new Uint8Array(encoder.encodeBuffer(samples.subarray(i, i + 1152))));
  chunks.push(new Uint8Array(encoder.flush()));
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function pcmToMp3(data: string | undefined, mimeType: string | undefined): Promise<Uint8Array> {
  if (!data) throw new VoiceError('bad-audio', 'A resposta veio sem áudio.');
  const {samples, rate} = pcmFrom(fromBase64(data), mimeType ?? '');
  if (!samples.length) throw new VoiceError('bad-audio', 'A resposta veio sem áudio.');
  return encodeMp3(samples, rate);
}

async function viaFirebase(config: VoiceConfig, text: string): Promise<Uint8Array> {
  const preset = VOICE_PROVIDERS[0];
  try {
    const model = getGenerativeModel(getAI(app, {backend: new GoogleAIBackend()}), {
      model: config.model?.trim() || preset.model,
      generationConfig: {
        responseModalities: [ResponseModality.AUDIO],
        speechConfig: {voiceConfig: {prebuiltVoiceConfig: {voiceName: voiceName('firebase', config.voice)}}}
      }
    });
    const {response} = await model.generateContent(text);
    const part = response.inlineDataParts()?.[0]?.inlineData;
    return await pcmToMp3(part?.data, part?.mimeType);
  } catch (e) {
    if (e instanceof VoiceError) throw e;
    const msg = String((e as Error).message ?? e);
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw new VoiceError('quota', 'A cota grátis de voz do Gemini acabou por hoje.');
    throw new VoiceError('provider', 'Não consegui gerar a voz pelo Gemini do Firebase.');
  }
}

async function viaHttp(id: string, config: VoiceConfig, text: string): Promise<Uint8Array> {
  let req: {url: string; init: RequestInit};
  try { req = speechRequest(id, config, text); } catch (e) { throw new VoiceError('key', (e as Error).message); }
  let res: Response;
  try { res = await fetch(req.url, req.init); } catch { throw new VoiceError('other', `Não consegui falar com ${label(id)}. Confira a internet.`); }
  if (!res.ok) {
    const kind = classifyStatus(res.status);
    const msg = kind === 'quota' ? `${label(id)}: cota ou limite do plano grátis atingido (${res.status}).` : kind === 'key' ? `${label(id)} recusou a chave.` : `${label(id)} respondeu com erro ${res.status}.`;
    throw new VoiceError(kind, msg);
  }
  if (id === 'gemini') {
    let part;
    try { part = (await res.json())?.candidates?.[0]?.content?.parts?.find((p: {inlineData?: unknown}) => p.inlineData)?.inlineData; } catch { part = undefined; }
    return pcmToMp3(part?.data, part?.mimeType);
  }
  const mp3 = new Uint8Array(await res.arrayBuffer());
  if (!mp3.length) throw new VoiceError('bad-audio', 'A resposta veio sem áudio.');
  return mp3;
}

/** Gera o áudio de uma frase e devolve o MP3 em base64. */
export async function synthesize(id: string, config: VoiceConfig, text: string): Promise<string> {
  const mp3 = id === 'firebase' ? await viaFirebase(config, text) : await viaHttp(id, config, text);
  return toBase64(mp3);
}

/** Reserva o card para este aparelho (2 min), para dois aparelhos não gastarem a cota no mesmo card. */
export async function claimCard(cardId: string, device: string, now = Date.now()): Promise<boolean> {
  const ref = doc(cardsCol(), cardId);
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref);
    const data = snap.data();
    if (!data || data.audio || data.deleted || !data.audioPending) return false;
    const claim = data.audioClaim as {by: string; at: number} | undefined;
    if (claim && claim.by !== device && now - claim.at < 120000) return false;
    tx.update(ref, {audioClaim: {by: device, at: now}});
    return true;
  });
}

/** Grava o MP3 e marca o card com áudio, numa só gravação. */
export async function saveCardAudio(cardId: string, mp3: string): Promise<void> {
  const batch = writeBatch(db);
  batch.set(audioDoc(cardId), {mp3});
  batch.update(doc(cardsCol(), cardId), {audio: true, audioPending: false, audioClaim: deleteField(), updatedAt: Date.now()});
  await acked(batch.commit());
}

export function deviceId(): string {
  let id = localStorage.getItem('titan.device');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('titan.device', id); }
  return id;
}
