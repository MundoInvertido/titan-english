// A voz do navegador com um speechSynthesis de mentira, que imita o Chrome: fala pedida logo após cancel() é engolida.
import {test, mock} from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({apis: ['setTimeout', 'Date']});
const synth = {
  speaking: false, pending: false, voices: [{name: 'us', lang: 'en-US', localService: true, default: true}],
  spoken: [], cancelledAt: -Infinity, dead: false, current: null,
  getVoices() { return this.voices; }, addEventListener() {}, removeEventListener() {}, resume() {},
  cancel() { if (this.speaking) this.cancelledAt = Date.now(); this.speaking = false; this.current = null; },
  speak(u) {
    this.spoken.push(u.text); this.speaking = true; this.current = u;
    if (!this.dead && Date.now() - this.cancelledAt >= 50) u.onstart?.();
  }
};
globalThis.speechSynthesis = synth;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const {browserSay, stopBrowserVoice} = await import('../src/data/browser-voice.ts');
const flush = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
const reset = () => { stopBrowserVoice(); mock.timers.tick(10000); synth.spoken = []; synth.dead = false; };

test('parar e falar em seguida espera o Chrome terminar o cancelamento', async () => {
  reset();
  browserSay('um'); await flush();
  stopBrowserVoice(); // é o que o player do card faz antes de tocar o próximo
  browserSay('dois'); await flush();
  assert.deepEqual(synth.spoken, ['um']);
  mock.timers.tick(250);
  assert.deepEqual(synth.spoken, ['um', 'dois']);
});

test('sem nada tocando, fala na hora', async () => {
  reset();
  browserSay('um'); await flush();
  assert.deepEqual(synth.spoken, ['um']);
});

test('fala que não começa: espera uma voz lenta sem recomeçar e, depois de 15 s, avisa', async () => {
  reset();
  synth.dead = true;
  const errors = [];
  browserSay('um', {onError: e => errors.push(e)}); await flush();
  mock.timers.tick(14000);
  assert.deepEqual(errors, []);
  mock.timers.tick(1000);
  assert.deepEqual(synth.spoken, ['um']);
  assert.deepEqual(errors, ['timeout']);
});

test('fala que começou não é repetida, por mais longa que seja', async () => {
  reset();
  browserSay('longa'); await flush();
  mock.timers.tick(60000);
  assert.deepEqual(synth.spoken, ['longa']);
});

test('sem vozes na lista, só a primeira fala espera por elas', async () => {
  reset();
  synth.voices = [];
  browserSay('um'); await flush();
  mock.timers.tick(2000); await flush();
  assert.deepEqual(synth.spoken, ['um']);
  stopBrowserVoice(); mock.timers.tick(1000);
  browserSay('dois'); await flush();
  assert.deepEqual(synth.spoken, ['um', 'dois']);
});
