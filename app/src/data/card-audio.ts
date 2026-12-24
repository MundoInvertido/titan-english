// Player do áudio do card: toca o MP3 da IA quando há; senão, a voz do navegador.
import {loadAudio, type Card} from './cards';
import {browserSay, stopBrowserVoice} from './browser-voice';
import {browserRate} from '../domain/browser-voice.mjs';
import {ttsText} from '../domain/voice.mjs';

export type CardAudioStatus = 'idle' | 'loading' | 'playing' | 'paused';
export interface CardAudioState {status: CardAudioStatus; source: 'ai' | 'browser' | null; progress: number; error: string}

export const CARD_RATES = [0.6, 0.8, 1, 1.2];
const RATE_KEY = 'titan.cardRate';
export const savedCardRate = () => { const r = Number(localStorage.getItem(RATE_KEY)); return CARD_RATES.includes(r) ? r : 1; };

const IDLE: CardAudioState = {status: 'idle', source: null, progress: 0, error: ''};

const ERRORS: Record<string, string> = {
  'not-allowed': 'O navegador bloqueou o som. Toque no play para ouvir.',
  timeout: 'A voz do navegador não respondeu. Toque no play para tentar de novo.',
  unsupported: 'Este navegador não tem voz para ler o card.'
};

class CardAudio {
  private state: CardAudioState = IDLE;
  private listeners = new Set<(s: CardAudioState) => void>();
  private audio: HTMLAudioElement | null = null;
  private card: Card | null = null;
  private rate = savedCardRate();
  private run = 0;

  get current() { return this.state; }
  get cardId() { return this.card?.id ?? null; }

  subscribe(fn: (s: CardAudioState) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private set(patch: Partial<CardAudioState>) {
    this.state = {...this.state, ...patch};
    for (const fn of this.listeners) fn(this.state);
  }

  setRate(rate: number) {
    this.rate = rate;
    localStorage.setItem(RATE_KEY, String(rate));
    if (this.audio) this.audio.playbackRate = rate;
    // A voz do navegador não muda de velocidade no meio: recomeça com a nova.
    else if (this.card && this.state.status === 'playing' && this.state.source === 'browser') this.speak(this.card, this.run);
  }

  /** O navegador só libera o som depois de um toque na página: o primeiro toque, em qualquer lugar, toca o card que ficou esperando. */
  private playOnGesture(card: Card, run: number) {
    const events = ['click', 'keyup'];
    const retry = () => {
      events.forEach(e => removeEventListener(e, retry));
      // Depois dos botões da tela: se o toque já mudou o áudio (play, Falar, outro card), não faz nada.
      setTimeout(() => { if (run === this.run && this.state.status === 'idle') void this.play(card); });
    };
    events.forEach(e => addEventListener(e, retry));
  }

  /** Toca o card do começo. */
  async play(card: Card) {
    this.silence();
    const run = ++this.run;
    this.card = card;
    this.set({status: 'loading', source: null, progress: 0, error: ''});
    if (card.audio) {
      const mp3 = await loadAudio(card.id).catch(() => null);
      if (run !== this.run) return;
      if (mp3) {
        const a = new Audio(`data:audio/mpeg;base64,${mp3}`);
        a.playbackRate = this.rate;
        a.ontimeupdate = () => { if (run === this.run && a.duration) this.set({progress: a.currentTime / a.duration}); };
        a.onended = () => { if (run === this.run) { this.audio = null; this.set({status: 'idle', progress: 1}); } };
        this.audio = a;
        this.set({source: 'ai'});
        try { await a.play(); if (run === this.run) this.set({status: 'playing'}); return; }
        catch (e) {
          if (run !== this.run) return;
          this.audio = null;
          // Sem toque do usuário o navegador bloqueia: não troca de voz, só pede o toque.
          if ((e as Error).name === 'NotAllowedError') { this.set({status: 'idle', error: ERRORS['not-allowed']}); this.playOnGesture(card, run); return; }
        }
      }
    }
    this.speak(card, run);
  }

  private speak(card: Card, run: number) {
    const text = ttsText(card.front);
    this.set({status: 'playing', source: 'browser', progress: 0, error: ''});
    browserSay(text, {
      rate: browserRate(this.rate),
      onBoundary: i => { if (run === this.run && text.length) this.set({progress: i / text.length}); },
      onEnd: () => { if (run === this.run) this.set({status: 'idle', progress: 1}); },
      onError: err => {
        if (run !== this.run) return;
        this.set({status: 'idle', error: ERRORS[err] ?? 'A voz do navegador não conseguiu ler o card.'});
        if (err === 'not-allowed') this.playOnGesture(card, run);
      }
    });
  }

  pause() {
    if (this.state.status !== 'playing') return;
    if (this.audio) this.audio.pause();
    else { this.run++; stopBrowserVoice(); } // pause() da voz do navegador falha no Android: continuar recomeça a frase.
    this.set({status: 'paused'});
  }

  resume() {
    if (this.state.status !== 'paused' || !this.card) return;
    if (this.audio) { const a = this.audio; void a.play().then(() => this.set({status: 'playing'}), () => this.stop()); }
    else this.speak(this.card, ++this.run);
  }

  /** Play/pausa num botão só: parado ou no fim, recomeça. */
  toggle(card: Card) {
    if (this.card?.id === card.id && this.state.status === 'playing') this.pause();
    else if (this.card?.id === card.id && this.state.status === 'paused') this.resume();
    else void this.play(card);
  }

  private silence() {
    if (this.audio) { this.audio.onended = null; this.audio.ontimeupdate = null; this.audio.pause(); this.audio = null; }
    stopBrowserVoice();
  }

  stop() {
    this.run++;
    this.silence();
    this.card = null;
    this.set(IDLE);
  }
}

export const cardAudio = new CardAudio();
