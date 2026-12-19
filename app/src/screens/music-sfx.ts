// Sons curtos do jogo Music, gerados na hora (sem arquivos de áudio).
let ctx: AudioContext | null = null;

function tone(freqs: number[], dur = 0.09, type: OscillatorType = 'sine', gap = 0.07, vol = 0.07) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const t0 = ctx.currentTime;
    freqs.forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = type;
      o.frequency.value = f;
      const at = t0 + i * gap;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(ctx!.destination);
      o.start(at);
      o.stop(at + dur + 0.02);
    });
  } catch { /* sem áudio: o jogo segue mudo */ }
}

export const sfx = {
  right: () => tone([660, 880]),
  wrong: () => tone([220, 165], 0.16, 'square', 0.1, 0.04),
  bonus: () => tone([523, 659, 784, 1047], 0.1, 'triangle', 0.07),
  perfect: () => tone([784, 988, 1175], 0.12, 'triangle', 0.08),
  over: () => tone([392, 330, 262], 0.22, 'sine', 0.18),
  record: () => tone([523, 659, 784, 1047, 1319], 0.14, 'triangle', 0.09),
};
