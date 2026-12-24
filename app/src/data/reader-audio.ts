// Leitura em voz alta no leitor: voz do navegador ou da OpenAI (com áudio guardado no aparelho).
import {audioKey, nextPos} from '../domain/sentences.mjs';
import {synthesize, voiceConfig, type VoiceConfig} from './voice';
import type {ProvidersDoc} from './providers';
import {browserSay, stopBrowserVoice} from './browser-voice';

export interface Pos {part: number; para: number; sent: number}
export type PlayerState = 'playing' | 'paused' | 'stopped';

// ---- Cache no IndexedDB: 'mp3' guarda o áudio; 'meta' guarda tamanho e uso, para apagar os mais antigos sem ler os áudios.
const MAX_BYTES = 50 * 1024 * 1024;
let opened: Promise<IDBDatabase> | null = null;
function openDb(): Promise<IDBDatabase> {
  return opened ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('titan-audio', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('mp3', {keyPath: 'key'});
      r.result.createObjectStore('meta', {keyPath: 'key'}).createIndex('at', 'at');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { opened = null; reject(r.error); };
  });
}
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export async function getCached(key: string): Promise<string | null> {
  const db = await openDb();
  const hit = await done(db.transaction('mp3').objectStore('mp3').get(key)) as {b64: string} | undefined;
  if (!hit) return null;
  db.transaction('meta', 'readwrite').objectStore('meta').put({key, size: hit.b64.length, at: Date.now()});
  return hit.b64;
}

export async function putCached(key: string, b64: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['mp3', 'meta'], 'readwrite');
  tx.objectStore('mp3').put({key, b64});
  tx.objectStore('meta').put({key, size: b64.length, at: Date.now()});
  await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
  await trimCache();
}

/** Apaga os áudios usados há mais tempo até o total ficar abaixo do limite. */
export async function trimCache(maxBytes = MAX_BYTES): Promise<void> {
  const db = await openDb();
  const metas = await done(db.transaction('meta').objectStore('meta').index('at').getAll()) as {key: string; size: number}[];
  let total = metas.reduce((n, m) => n + m.size, 0);
  if (total <= maxBytes) return;
  const tx = db.transaction(['mp3', 'meta'], 'readwrite');
  for (const m of metas) {
    if (total <= maxBytes) break;
    tx.objectStore('mp3').delete(m.key);
    tx.objectStore('meta').delete(m.key);
    total -= m.size;
  }
}

/** A voz da OpenAI pode ser usada no leitor? (há chave de voz, ou a do provedor de texto) */
export const openaiVoiceReady = (providers: ProvidersDoc) => !!voiceConfig(providers, 'openai').key;

// ---- Player
interface Options {
  counts: number[][];
  text: (pos: Pos) => string;
  onSentence: (pos: Pos | null) => void;
  onState: (state: PlayerState) => void;
  onNotice: (message: string) => void;
  /** A voz terminou a frase: true segura a leitura nela (não vale dentro de playRange). */
  onSentenceEnd?: (pos: Pos) => boolean;
}

export class ReaderPlayer {
  private gen = 0;
  private pos: Pos | null = null;
  private audio: HTMLAudioElement | null = null;
  private rate = 1;
  private config: VoiceConfig | null = null;
  private state: PlayerState = 'stopped';
  /** Trecho avulso em andamento (playRange): segura ao terminar `to`. */
  private range: {to: Pos; rate?: number} | null = null;
  private inflight = new Map<string, Promise<string>>();

  constructor(private o: Options) {}

  /** Liga (com a configuração) ou desliga (null) a voz da OpenAI. Vale a partir da próxima frase. */
  setOpenAI(config: VoiceConfig | null) { this.config = config; }
  setCounts(counts: number[][]) { this.o.counts = counts; }

  setRate(rate: number) {
    this.rate = rate;
    if (this.audio) this.audio.playbackRate = this.speed();
  }

  play(pos: Pos) {
    this.range = null;
    this.start(pos);
  }

  /** Toca só de `from` a `to` e segura no fim. `rate` vale só para este trecho. */
  playRange(from: Pos, to: Pos, rate?: number) {
    this.range = {to, rate};
    this.start(from);
  }

  /** Cala a voz agora (também a de outra fala do app, como o Ouvir da correção) e fica parado na frase, sem sair da leitura. */
  hold() {
    if (this.state === 'stopped') { stopBrowserVoice(); return; }
    this.gen++;
    this.range = null;
    this.silence();
    this.setState('paused');
  }

  private start(pos: Pos) {
    this.silence();
    this.setState('playing');
    void this.say(pos, ++this.gen);
  }

  private speed() { return this.range?.rate ?? this.rate; }

  pause() {
    if (this.state !== 'playing') return;
    this.setState('paused');
    if (this.audio) this.audio.pause();
    else { this.gen++; stopBrowserVoice(); } // pause() do navegador falha no Android: recomeça a frase ao continuar.
  }

  resume() {
    if (this.state !== 'paused' || !this.pos) return;
    this.setState('playing');
    if (this.audio) void this.audio.play().catch(() => this.stop());
    else void this.say(this.pos, ++this.gen);
  }

  stop() {
    this.gen++;
    this.range = null;
    this.silence();
    this.pos = null;
    this.o.onSentence(null);
    this.setState('stopped');
  }

  private setState(s: PlayerState) { this.state = s; this.o.onState(s); }

  private silence() {
    if (this.audio) { this.audio.onended = null; this.audio.pause(); this.audio = null; }
    stopBrowserVoice();
  }

  private next(pos: Pos, gen: number) {
    if (gen !== this.gen) return;
    const to = this.range?.to;
    const held = to ? to.part === pos.part && to.para === pos.para && to.sent === pos.sent : this.o.onSentenceEnd?.(pos);
    if (held) { this.hold(); return; }
    const n = nextPos(this.o.counts, pos);
    if (n) void this.say(n, gen); else this.stop();
  }

  private async say(pos: Pos, gen: number) {
    if (gen !== this.gen) return;
    this.pos = pos;
    this.o.onSentence(pos);
    const text = this.o.text(pos);
    if (this.config) {
      const config = this.config;
      try {
        const b64 = await this.fetchAudio(config, text);
        if (gen !== this.gen) return;
        const after = nextPos(this.o.counts, pos);
        if (after) this.fetchAudio(config, this.o.text(after)).catch(() => {});
        const a = new Audio(`data:audio/mpeg;base64,${b64}`);
        a.playbackRate = this.speed();
        a.onended = () => { this.audio = null; this.next(pos, gen); };
        this.audio = a;
        if (this.state === 'playing') await a.play();
        return;
      } catch (e) {
        if (gen !== this.gen) return;
        this.audio = null;
        this.config = null;
        this.o.onNotice(`Voz da OpenAI indisponível: ${(e as Error).message} Seguindo com a voz do navegador.`);
      }
    }
    browserSay(text, {
      rate: this.speed(),
      onEnd: () => this.next(pos, gen),
      onError: err => {
        if (err === 'not-allowed' || err === 'unsupported') { this.o.onNotice('O navegador não deixou a voz falar. Toque em Ouvir de novo.'); this.stop(); }
        else if (err === 'timeout') { this.o.onNotice('A voz do navegador não respondeu. Toque em Ouvir de novo.'); this.stop(); }
        else this.next(pos, gen);
      }
    });
  }

  /** Áudio da frase: do aparelho, ou gerado pela OpenAI e guardado. Pedidos iguais em andamento são reaproveitados. */
  private fetchAudio(config: VoiceConfig, text: string): Promise<string> {
    const key = audioKey(config, text);
    const running = this.inflight.get(key);
    if (running) return running;
    const p = (async () => {
      const hit = await getCached(key).catch(() => null);
      if (hit) return hit;
      const b64 = await synthesize('openai', config, text);
      await putCached(key, b64).catch(() => {});
      return b64;
    })();
    this.inflight.set(key, p);
    p.then(() => this.inflight.delete(key), () => this.inflight.delete(key));
    return p;
  }
}
