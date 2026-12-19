// Voz do navegador (Web Speech), com os cuidados que o Chrome do Android pede:
// - a lista de vozes chega depois (voiceschanged): esperamos até 2 s antes do primeiro uso;
// - escolhemos a voz inglesa de forma explícita (o Chrome do Android chama o idioma de en_US e, só com lang, pode ficar mudo);
// - falar logo depois de cancel() pode ser descartado: com algo tocando, esperamos um pouco antes do speak();
// - a fala fica guardada numa variável, senão o coletor de lixo do Chrome pode cortá-la no meio.
// É o mesmo caminho do Readest no navegador (WebSpeechClient). Apps nativos, como o Moon+ Reader, falam direto com o motor do Android.
import {pickEnglishVoice, voiceLang} from '../domain/browser-voice.mjs';

const synth = (): SpeechSynthesis | null => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

let voices: Promise<SpeechSynthesisVoice[]> | null = null;
/** Vozes do navegador; espera o voiceschanged por até 2 s (há aparelhos que nunca o disparam). */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = s.getVoices();
  if (now.length) return Promise.resolve(now);
  return voices ??= new Promise(resolve => {
    const finish = () => { clearTimeout(timer); s.removeEventListener('voiceschanged', finish); const list = s.getVoices(); if (!list.length) voices = null; resolve(list); };
    const timer = setTimeout(finish, 2000);
    s.addEventListener('voiceschanged', finish);
  });
}

let gen = 0;
let held: SpeechSynthesisUtterance | null = null;

export interface SayOptions {rate?: number; onEnd?: () => void; onError?: (error: string) => void; onBoundary?: (charIndex: number) => void}

/** Para a voz do navegador e descarta falas que ainda iam começar. */
export function stopBrowserVoice(): void {
  gen++;
  held = null;
  synth()?.cancel();
}

/** Fala o texto em inglês. Interrompe o que estava falando. onEnd e onError só valem para esta fala. */
export function browserSay(text: string, o: SayOptions = {}): void {
  const s = synth();
  if (!s) { o.onError?.('unsupported'); return; }
  const busy = s.speaking || s.pending;
  stopBrowserVoice();
  const mine = gen;
  const go = (list: SpeechSynthesisVoice[], withVoice: boolean) => {
    if (mine !== gen) return;
    const u = new SpeechSynthesisUtterance(text);
    const voice = withVoice ? pickEnglishVoice(list) as SpeechSynthesisVoice | null : null;
    if (voice) u.voice = voice;
    u.lang = voice ? voiceLang(voice) : 'en-US';
    u.rate = o.rate ?? 1;
    u.onend = () => { if (mine === gen) { held = null; o.onEnd?.(); } };
    u.onboundary = e => { if (mine === gen) o.onBoundary?.(e.charIndex); };
    u.onerror = e => {
      if (mine !== gen || e.error === 'interrupted' || e.error === 'canceled') return;
      // Voz escolhida recusada: tenta uma vez com a voz padrão do navegador.
      if (voice && (e.error === 'language-unavailable' || e.error === 'voice-unavailable' || e.error === 'synthesis-failed')) { go(list, false); return; }
      held = null;
      o.onError?.(e.error);
    };
    held = u;
    s.resume(); // o Chrome às vezes fica preso em pausa e engole as falas seguintes
    s.speak(u);
  };
  void loadVoices().then(list => {
    if (mine !== gen) return;
    if (busy) setTimeout(() => go(list, true), 250); else go(list, true);
  });
}

// Começa a carregar as vozes já ao abrir o app, para a primeira fala não esperar.
void loadVoices();
