// Falar a frase do card: microfone, reconhecimento do navegador, explicação da IA e histórico das notas.
import {addDoc, collection, onSnapshot, query, where, type Unsubscribe} from 'firebase/firestore';
import {getAI, getGenerativeModel, GoogleAIBackend} from 'firebase/ai';
import {app, db, currentUid} from '../firebase';
import {GEMINI_MODEL} from './gemini';
import {acked} from './texts';
import type {ProvidersDoc} from './providers';
import {buildFeedbackPrompt, buildTranscribePrompt, encodeWav, geminiAudioRequest, openaiFeedbackRequest, openaiKey, parseFeedback, parseTranscript, OPENAI_FEEDBACK_MODEL, OPENAI_TRANSCRIBE_MODEL} from '../domain/speech.mjs';
import {fail, initialOrder, runChain} from '../domain/providers.mjs';
import {today} from '../domain/voice.mjs';

// O TypeScript não traz os tipos do reconhecimento de voz; só o que usamos.
interface RecognitionAlternative {transcript: string}
interface RecognitionEvent {results: ArrayLike<ArrayLike<RecognitionAlternative>>}
interface Recognition {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  onresult: ((e: RecognitionEvent) => void) | null; onerror: ((e: {error: string}) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionCtor = new () => Recognition;
const recognitionCtor = (): RecognitionCtor | undefined =>
  (globalThis as unknown as {SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor}).SpeechRecognition
  ?? (globalThis as unknown as {webkitSpeechRecognition?: RecognitionCtor}).webkitSpeechRecognition;

export function speechSupport(): {recognition: boolean; recording: boolean} {
  return {recognition: !!recognitionCtor(), recording: typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia};
}

export interface Heard {alternatives: string[]; blob: Blob | null}

const ERRORS: Record<string, string> = {
  'not-allowed': 'O navegador não deixou usar o microfone. Libere o microfone para este site e tente de novo.',
  'service-not-allowed': 'O navegador não deixou usar o reconhecimento de voz.',
  'no-speech': 'Não ouvi nada. Toque em Falar e leia a frase em voz alta.',
  'audio-capture': 'Não encontrei o microfone.',
  network: 'O reconhecimento de voz precisa de internet.'
};
const message = (code: string) => ERRORS[code] ?? 'O reconhecimento de voz falhou. Tente de novo.';

/** No celular o navegador não divide o microfone: gravar e reconhecer juntos faz o reconhecimento ouvir silêncio. */
export const isMobile = (): boolean =>
  (navigator as unknown as {userAgentData?: {mobile?: boolean}}).userAgentData?.mobile ?? /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

export type ListenMode = 'both' | 'recognize' | 'record';

/** Modo do Falar com o reconhecimento do navegador: só reconhece, sem gravar junto (gravar ao mesmo tempo
 * piora ou silencia o reconhecimento em alguns aparelhos). Sem reconhecimento, só grava. */
export function listenMode(): ListenMode {
  return speechSupport().recognition ? 'recognize' : 'record';
}

interface LiveResult {isFinal: boolean; length: number; [k: number]: RecognitionAlternative}
interface LiveEvent {resultIndex: number; results: ArrayLike<LiveResult>}

/**
 * Reconhecimento contínuo (karaokê): entrega cada trecho enquanto é ouvido (`final` = texto fechado) com uma
 * chave estável por trecho. Religa sozinho quando o navegador para (silêncio), até `stop`. Null sem suporte.
 */
export function listenContinuous(cb: {onResult: (key: string, text: string, final: boolean) => void; onState?: (on: boolean) => void; onError: (msg: string) => void}): {stop: () => void} | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  let stopped = false, session = 0;
  let rec: Recognition | null = null;
  const begin = () => {
    const s = ++session;
    const r = new Ctor();
    r.lang = 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    (r as unknown as {onresult: (e: LiveEvent) => void}).onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res[0]) cb.onResult(`${s}:${i}`, res[0].transcript, res.isFinal);
      }
    };
    r.onerror = e => {
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(e.error)) { stopped = true; cb.onError(message(e.error)); }
    };
    r.onend = () => { cb.onState?.(false); if (!stopped) setTimeout(() => { if (!stopped) begin(); }, 250); };
    try { r.start(); cb.onState?.(true); } catch { stopped = true; cb.onError(message('')); }
    rec = r;
  };
  begin();
  return {stop() { stopped = true; rec?.abort(); }};
}

/** Reconhece e/ou grava uma fala. Fecha o microfone sempre. */
export function listen(cb: {onDone: (h: Heard) => void; onError: (msg: string) => void; onLevel?: (level: number) => void}, mode: ListenMode, maxMs = 15000): {stop: () => void; cancel: () => void} {
  const Ctor = mode === 'record' ? undefined : recognitionCtor();
  const wantsRecorder = mode !== 'recognize';
  let stopped = false, finished = false;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rec: Recognition | null = null;
  let recDone = !Ctor, recorderDone = true;
  let alternatives: string[] = [];
  let error = '';
  const chunks: Blob[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  const closeMic = () => stream?.getTracks().forEach(t => t.stop());
  const stopRecorder = () => { if (recorder && recorder.state !== 'inactive') recorder.stop(); };
  const finish = () => {
    if (finished || !recDone || !recorderDone) return;
    finished = true;
    clearTimeout(timer);
    closeMic();
    const blob = chunks.length ? new Blob(chunks, {type: recorder?.mimeType || chunks[0].type}) : null;
    if (Ctor && !alternatives.length) return cb.onError(error || message('no-speech'));
    if (!Ctor && !blob) return cb.onError(message('no-speech'));
    cb.onDone({alternatives, blob});
  };

  const startRecognition = () => {
    rec = new Ctor!();
    rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 5; rec.continuous = false;
    rec.onresult = e => { const first = e.results[0]; if (first) alternatives = Array.from(first, a => a.transcript.trim()).filter(Boolean); };
    rec.onerror = e => { error = `${message(e.error)} (código: ${e.error})`; };
    rec.onend = () => { recDone = true; stopRecorder(); finish(); };
    try { rec.start(); } catch { error = message(''); recDone = true; stopRecorder(); finish(); }
  };

  void (async () => {
    if (wantsRecorder) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio: true});
      } catch {
        finished = true;
        cb.onError(message('not-allowed'));
        return;
      }
      if (stopped) { closeMic(); return; }
      try {
        recorder = new MediaRecorder(stream);
        recorderDone = false;
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onstop = () => { recorderDone = true; finish(); };
        recorder.start();
      } catch {
        recorder = null; recorderDone = true; closeMic();
      }
    }
    if (Ctor) startRecognition();
    else if (!recorder) { finished = true; cb.onError('Este navegador não consegue gravar nem reconhecer a voz.'); return; }
    else if (stream) watchSilence(stream, () => !stopped && !finished, stop, cb.onLevel);
    timer = setTimeout(stop, maxMs);
  })();

  function stop() {
    stopped = true;
    clearTimeout(timer);
    if (rec) rec.stop();
    else stopRecorder();
  }
  /** Desiste da fala e solta o microfone na hora, sem avisar ninguém. */
  function cancel() {
    stopped = finished = true;
    clearTimeout(timer);
    rec?.abort();
    stopRecorder();
    closeMic();
  }
  return {stop, cancel};
}

/** Só gravando: para sozinho depois de 1,3 s de silêncio que venha após alguma fala. */
function watchSilence(stream: MediaStream, active: () => boolean, stop: () => void, onLevel?: (level: number) => void): void {
  let ctx: AudioContext;
  try { ctx = new AudioContext(); } catch { return; }
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Float32Array(analyser.fftSize);
  let spoke = false, quietSince = 0;
  const tick = setInterval(() => {
    if (!active()) { clearInterval(tick); void ctx.close(); return; }
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (const v of data) sum += v * v;
    const rms = Math.sqrt(sum / data.length);
    onLevel?.(Math.min(1, rms * 8));
    const loud = rms > 0.02;
    const now = Date.now();
    if (loud) { spoke = true; quietSince = 0; }
    else if (spoke) {
      if (!quietSince) quietSince = now;
      else if (now - quietSince > 1300) { clearInterval(tick); void ctx.close(); stop(); }
    }
  }, 100);
}

/** Converte a gravação para WAV 16 kHz mono, em base64 (o formato que o Gemini aceita em qualquer aparelho). */
export async function toWav(blob: Blob): Promise<string> {
  const wav = await wavBytes(blob);
  let s = '';
  for (let i = 0; i < wav.length; i += 0x8000) s += String.fromCharCode(...wav.subarray(i, i + 0x8000));
  return btoa(s);
}

async function wavBytes(blob: Blob): Promise<Uint8Array> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try { decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { void ctx.close(); }
  const rate = 16000;
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const floats = (await off.startRendering()).getChannelData(0);
  const samples = new Int16Array(floats.length);
  for (let i = 0; i < floats.length; i++) samples[i] = Math.max(-1, Math.min(1, floats[i])) * 0x7fff;
  return encodeWav(samples, rate);
}

/** Transcrição pela OpenAI, para a nota (paga, mais precisa que o reconhecimento do navegador). */
export async function transcribeOpenAI(providers: ProvidersDoc, blob: Blob): Promise<string> {
  const key = openaiKey(providers);
  if (!key) throw fail('key', 'Cole a chave da OpenAI em Ajustes.');
  const form = new FormData();
  form.append('file', new Blob([await wavBytes(blob) as BlobPart], {type: 'audio/wav'}), 'fala.wav');
  form.append('model', OPENAI_TRANSCRIBE_MODEL);
  form.append('language', 'en');
  let res: Response;
  try { res = await fetch('https://api.openai.com/v1/audio/transcriptions', {method: 'POST', headers: {Authorization: `Bearer ${key}`}, body: form}); }
  catch { throw fail('other', 'Não consegui falar com a OpenAI. Confira a internet e a chave em Ajustes: no navegador, uma chave recusada aparece como falha de conexão.'); }
  if (res.status === 401 || res.status === 403) throw fail('key', 'A OpenAI recusou a chave. Confira se ela está certa e ativa.');
  if (res.status === 429) throw fail('quota', 'OpenAI: limite ou saldo atingido.');
  if (!res.ok) throw fail('other', `A OpenAI respondeu com erro ${res.status} na transcrição.`);
  const text = (await res.json().catch(() => null))?.text;
  if (typeof text !== 'string') throw fail('other', 'A OpenAI respondeu em um formato inesperado.');
  return text.trim();
}

async function viaOpenAI(key: string, prompt: string, wav: string): Promise<string> {
  const {url, init} = openaiFeedbackRequest(key, prompt, wav);
  let res: Response;
  try { res = await fetch(url, init); } catch { throw fail('other', 'Não consegui falar com a OpenAI. Confira a internet e a chave em Ajustes: no navegador, uma chave recusada aparece como falha de conexão.'); }
  if (res.status === 401 || res.status === 403) throw fail('key', 'A OpenAI recusou a chave. Confira se ela está certa e ativa.');
  if (res.status === 429) throw fail('quota', 'OpenAI: limite ou saldo atingido.');
  if (!res.ok) throw fail('other', `A OpenAI respondeu com erro ${res.status} (modelo ${OPENAI_FEEDBACK_MODEL}).`);
  const content = (await res.json().catch(() => null))?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content) throw fail('other', 'A OpenAI respondeu em um formato inesperado.');
  return content;
}

export interface Feedback {score: number; words: {word: string; ok: boolean; heard: string; tip: string}[]; summary: string}

async function viaFirebase(prompt: string, wav: string): Promise<string> {
  if (!navigator.onLine) throw fail('other', 'Sem internet. Tente de novo quando voltar.');
  try {
    const model = getGenerativeModel(getAI(app, {backend: new GoogleAIBackend()}), {model: GEMINI_MODEL, generationConfig: {responseMimeType: 'application/json'}});
    const result = await model.generateContent([{type: 'text', text: prompt}, {type: 'inlineData', inlineData: {mimeType: 'audio/wav', data: wav}}]);
    return result.response.text();
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(msg)) throw fail('quota', 'A cota gratuita do Gemini acabou por agora. Tente mais tarde.');
    throw fail('other', `Não consegui falar com o Gemini pelo Firebase (${msg.replace(/\s+/g, ' ').slice(0, 140)}).`);
  }
}

async function viaKey(config: {key?: string; model?: string}, prompt: string, wav: string): Promise<string> {
  const {url, init} = geminiAudioRequest(config, prompt, wav);
  let res: Response;
  try { res = await fetch(url, init); } catch { throw fail('other', 'Não consegui falar com o Google Gemini. Confira a internet.'); }
  if (res.status === 401 || res.status === 403) throw fail('key', 'O Google Gemini recusou a chave. Confira se ela está certa e ativa.');
  if (res.status === 429) throw fail('quota', 'Google Gemini: limite ou cota atingida. Tente mais tarde.');
  if (!res.ok) throw fail('other', `O Google Gemini respondeu com erro ${res.status}.`);
  let text: unknown;
  try {
    const parts = (await res.json())?.candidates?.[0]?.content?.parts;
    text = Array.isArray(parts) ? parts.map((p: {text?: string}) => p.text ?? '').join('') : undefined;
  } catch { text = undefined; }
  if (typeof text !== 'string' || !text) throw fail('other', 'O Google Gemini respondeu em um formato inesperado.');
  return text;
}

const state = {exhausted: new Map<string, string>(), notices: [] as string[]};

// Nesta sessão: a OpenAI recusou a chave ou ficou sem saldo; e se nenhuma transcrição remota funcionou.
let openaiDown = false;
let remoteDown = false;
/** A nota vem da transcrição remota (OpenAI, com o Gemini de reserva) quando há chave da OpenAI e o aparelho grava. */
export const remoteScoring = (providers: ProvidersDoc): boolean =>
  !remoteDown && !!openaiKey(providers) && speechSupport().recording;
export const markRemoteDown = (): void => { remoteDown = true; };

/** Transcreve a fala: OpenAI primeiro; se falhar, o Gemini (Firebase e chave do usuário). */
export async function transcribe(providers: ProvidersDoc, blob: Blob): Promise<{text: string; via: 'openai' | 'gemini'}> {
  if (!openaiDown && openaiKey(providers)) {
    try { return {text: await transcribeOpenAI(providers, blob), via: 'openai'}; }
    catch (e) { if ((e as {kind?: string}).kind === 'key' || (e as {kind?: string}).kind === 'quota') openaiDown = true; }
  }
  const wav = await toWav(blob);
  const prompt = buildTranscribePrompt();
  const gemini = initialOrder(providers).filter((id: string) => id === 'firebase' || id === 'gemini');
  const {value} = await runChain(gemini.length ? gemini : ['firebase'], providers.configs, async (id: string) => {
    const text = parseTranscript(id === 'firebase' ? await viaFirebase(prompt, wav) : await viaKey(providers.configs.gemini ?? {}, prompt, wav));
    if (text === null) throw fail('other', 'O Gemini respondeu em um formato inesperado.');
    return text;
  }, state, today(Date.now()));
  return {text: value as string, via: 'gemini'};
}

/** Explicação da IA sobre a fala: a OpenAI primeiro, quando há chave; depois o Gemini (Firebase e chave do usuário). */
export async function askFeedback(providers: ProvidersDoc, wav: string, card: {front: string; ipa: string; pronunciation: string}): Promise<Feedback> {
  const prompt = buildFeedbackPrompt({sentence: card.front, ipa: card.ipa, pron: card.pronunciation});
  const key = openaiKey(providers);
  const gemini = initialOrder(providers).filter((id: string) => id === 'firebase' || id === 'gemini');
  const order = [...(key ? ['openai'] : []), ...(gemini.length ? gemini : ['firebase'])];
  const configs = {...providers.configs, openai: {key, model: OPENAI_FEEDBACK_MODEL}};
  const {value} = await runChain(order, configs, async (id: string) => {
    const text = id === 'openai' ? await viaOpenAI(key, prompt, wav) : id === 'firebase' ? await viaFirebase(prompt, wav) : await viaKey(providers.configs.gemini ?? {}, prompt, wav);
    const parsed = parseFeedback(text);
    if (!parsed) throw fail('other', 'A IA respondeu em um formato inesperado. Tente de novo.');
    return parsed;
  }, state, today(Date.now()));
  return value as Feedback;
}

// Histórico: uma nota por tentativa. Sem orderBy, para não exigir índice composto.
export interface Attempt {cardId: string; score: number; method: 'browser' | 'openai' | 'ai'; at: number}
const speechCol = () => collection(db, `users/${currentUid()}/speech`);

export function saveAttempt(cardId: string, score: number, method: Attempt['method']): void {
  try { acked(addDoc(speechCol(), {cardId, score, method, at: Date.now()})).catch(() => {}); } catch { /* sem login: não guarda */ }
}

export function watchAttempts(cardId: string, cb: (a: Attempt[]) => void): Unsubscribe {
  try {
    return onSnapshot(query(speechCol(), where('cardId', '==', cardId)), snap => cb(snap.docs.map(d => d.data() as Attempt)), () => cb([]));
  } catch {
    cb([]);
    return () => {};
  }
}

const NOTICE_KEY = 'titan.speechNoticeSeen';
export const speechNoticeSeen = (): boolean => localStorage.getItem(NOTICE_KEY) === '1';
export const markSpeechNoticeSeen = (): void => localStorage.setItem(NOTICE_KEY, '1');
