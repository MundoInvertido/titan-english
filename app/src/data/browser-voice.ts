// Voz do navegador (Web Speech), com os cuidados que o Chrome do Android pede:
// - a lista de vozes chega depois (voiceschanged): esperamos até 2 s antes do primeiro uso;
// - escolhemos a voz inglesa de forma explícita (o Chrome do Android chama o idioma de en_US e, só com lang, pode ficar mudo);
// - falar logo depois de cancel() pode ser descartado: contamos a espera desde o último corte, feito aqui ou por quem chamou antes;
// - a fala pode nunca começar: avisamos depois de 15 s (a voz do Google vem da internet e, com o computador cheio, já levou 11 s);
// - a fala fica guardada numa variável, senão o coletor de lixo do Chrome pode cortá-la no meio.
// É o mesmo caminho do Readest no navegador (WebSpeechClient). Apps nativos, como o Moon+ Reader, falam direto com o motor do Android.
import {pickEnglishVoice, voiceLang} from '../domain/browser-voice.mjs';

const synth = (): SpeechSynthesis | null => (typeof speechSynthesis === 'undefined' ? null : speechSynthesis);

let voices: Promise<SpeechSynthesisVoice[]> | null = null;
let gaveUp = false; // já esperamos uma vez e não veio nenhuma: não atrasar cada fala
/** Vozes do navegador; espera o voiceschanged por até 2 s (há aparelhos que nunca o disparam). */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const s = synth();
  if (!s) return Promise.resolve([]);
  const now = s.getVoices();
  if (now.length || gaveUp) return Promise.resolve(now);
  return voices ??= new Promise(resolve => {
    const finish = () => { clearTimeout(timer); s.removeEventListener('voiceschanged', finish); const list = s.getVoices(); if (!list.length) { voices = null; gaveUp = true; } resolve(list); };
    const timer = setTimeout(finish, 2000);
    s.addEventListener('voiceschanged', finish);
  });
}

let gen = 0;
let held: SpeechSynthesisUtterance | null = null;
/** Quando a última fala foi cortada no meio. */
let cutAt = -Infinity;
let watchdog: ReturnType<typeof setTimeout> | undefined;
const AFTER_CUT_MS = 250;
const START_MS = 15000;

export interface SayOptions {rate?: number; onEnd?: () => void; onError?: (error: string) => void; onBoundary?: (charIndex: number) => void}

/** Para a voz do navegador e descarta falas que ainda iam começar. */
export function stopBrowserVoice(): void {
  gen++;
  clearTimeout(watchdog);
  const s = synth();
  if (s && (held || s.speaking || s.pending)) cutAt = Date.now();
  held = null;
  s?.cancel();
}

/** Fala o texto em inglês. Interrompe o que estava falando. onEnd e onError só valem para esta fala. */
export function browserSay(text: string, o: SayOptions = {}): void {
  const s = synth();
  if (!s) { o.onError?.('unsupported'); return; }
  stopBrowserVoice();
  const mine = gen;
  const afterCut = (fn: () => void) => { const wait = cutAt + AFTER_CUT_MS - Date.now(); if (wait > 0) setTimeout(fn, wait); else fn(); };
  const go = (list: SpeechSynthesisVoice[], withVoice: boolean) => {
    if (mine !== gen) return;
    clearTimeout(watchdog);
    const u = new SpeechSynthesisUtterance(text);
    const voice = withVoice ? pickEnglishVoice(list) as SpeechSynthesisVoice | null : null;
    if (voice) u.voice = voice;
    u.lang = voice ? voiceLang(voice) : 'en-US';
    u.rate = o.rate ?? 1;
    u.onstart = () => { if (held === u) clearTimeout(watchdog); };
    u.onend = () => { if (mine === gen && held === u) { clearTimeout(watchdog); held = null; o.onEnd?.(); } };
    u.onboundary = e => { if (mine === gen) o.onBoundary?.(e.charIndex); };
    u.onerror = e => {
      if (mine !== gen || held !== u || e.error === 'interrupted' || e.error === 'canceled') return;
      // Voz escolhida recusada: tenta uma vez com a voz padrão do navegador.
      if (voice && (e.error === 'language-unavailable' || e.error === 'voice-unavailable' || e.error === 'synthesis-failed')) { go(list, false); return; }
      clearTimeout(watchdog);
      held = null;
      o.onError?.(e.error);
    };
    held = u;
    s.resume(); // o Chrome às vezes fica preso em pausa e engole as falas seguintes
    watchdog = setTimeout(() => {
      if (mine !== gen || held !== u) return;
      held = null;
      cutAt = Date.now();
      s.cancel();
      o.onError?.('timeout');
    }, START_MS);
    s.speak(u);
  };
  void loadVoices().then(list => {
    if (mine !== gen) return;
    afterCut(() => go(list, true));
  });
}

// Começa a carregar as vozes já ao abrir o app, para a primeira fala não esperar.
void loadVoices();
