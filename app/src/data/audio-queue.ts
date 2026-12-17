import type {Card, Settings} from './cards';
import {saveVoiceUsage} from './cards';
import {DEFAULT_VOICE, type ProvidersDoc} from './providers';
import {claimCard, deviceId, saveCardAudio, synthesize, voiceConfig, VoiceError, type Outcome} from './voice';
import {applyOutcome, nextVoiceJob, shouldRun, today, ttsText} from '../domain/voice.mjs';
import {MAX_AUDIO_BYTES} from './importer-plan.mjs';

export interface QueueState {cards: Card[]; providers: ProvidersDoc; settings: Settings; ready: boolean}

/** Último erro da fila, só para Ajustes mostrar. Nunca vai para a tela do estudo. */
export let lastVoiceError = '';

/** Fila de áudio: a cada 5 s, se puder, dá áudio a um card pendente. Devolve a função que para a fila. */
export function startAudioQueue(get: () => QueueState): () => void {
  const skip = {cards: new Set<string>(), providers: new Set<string>()};
  const device = deviceId();
  let lastAt = 0;
  let running = false;

  async function tick() {
    if (running) return;
    const now = Date.now();
    const {cards, providers, settings, ready} = get();
    if (!shouldRun(navigator.onLine, ready, lastAt, now)) return;
    const day = today(now);
    const job = nextVoiceJob(cards, (providers.voice ?? DEFAULT_VOICE).order, settings.voiceUsage, day, skip, device, now);
    if (!job) return;
    running = true;
    try {
      let claimed = false;
      try { claimed = await claimCard(job.card.id, device, now); } catch { lastAt = now; return; }
      if (!claimed) { skip.cards.add(job.card.id); return; }
      lastAt = Date.now();
      let outcome: Outcome | 'ok' = 'other';
      try {
        const mp3 = await synthesize(job.provider, voiceConfig(providers, job.provider), ttsText(job.card.front));
        if (mp3.length * 0.75 > MAX_AUDIO_BYTES) throw new VoiceError('bad-audio', 'O áudio ficou grande demais.');
        await saveCardAudio(job.card.id, mp3);
        outcome = 'ok';
      } catch (e) {
        // Erro que não é do provedor (MP3, gravação) vem depois de gastar a cota: pula o card para não repetir.
        outcome = e instanceof VoiceError ? e.outcome : 'bad-audio';
        lastVoiceError = e instanceof VoiceError ? e.message : 'Falha ao gravar o áudio.';
      }
      const r = applyOutcome(get().settings.voiceUsage, day, job.provider, outcome);
      if (r.skipCard) skip.cards.add(job.card.id);
      if (r.skipProvider) skip.providers.add(job.provider);
      await saveVoiceUsage(r.usage).catch(() => {});
    } finally {
      running = false;
    }
  }

  const timer = setInterval(() => void tick(), 5000);
  void tick();
  return () => clearInterval(timer);
}
