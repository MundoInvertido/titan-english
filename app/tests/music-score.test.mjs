import test from 'node:test';
import assert from 'node:assert/strict';
import {SCORE, LIFE, newScore, scoreAnswer, bonusProgress, drainLife} from '../src/domain/music-score.mjs';

const play = (kinds, s = newScore()) => kinds.reduce(scoreAnswer, s);

test('acerto vale 10 × bônus; o bônus sobe a cada 5 acertos seguidos', () => {
  assert.equal(SCORE.base, 10);
  const s = play(Array(5).fill('right'));
  assert.equal(s.points, 50);
  assert.equal(s.multiplier, 2);
  assert.equal(play(['right'], s).points, 70);
});

test('o bônus para em ×4', () => {
  const s = play(Array(40).fill('right'));
  assert.equal(s.multiplier, SCORE.maxMultiplier);
  assert.equal(SCORE.maxMultiplier, 4);
});

test('erro ou pulo volta o bônus para ×1 e não dá pontos', () => {
  for (const kind of ['wrong', 'skip']) {
    const s = play([...Array(6).fill('right'), kind]);
    assert.equal(s.multiplier, 1);
    assert.equal(s.streak, 0);
    assert.equal(s.points, 50 + 20);
  }
});

test('acertar depois de errar vale metade (5) e não conta para o bônus', () => {
  const s = play(['wrong', 'retry']);
  assert.equal(s.points, 5);
  assert.equal(s.streak, 0);
  assert.equal(s.multiplier, 1);
});

test('vida: cada acerto devolve um pouco, sem passar de 100', () => {
  assert.equal(newScore().life, 100);
  const low = {...newScore(), life: 50};
  assert.equal(scoreAnswer(low, 'right').life, 50 + LIFE.rightGain);
  assert.equal(scoreAnswer(low, 'retry').life, 50 + LIFE.rightGain);
  assert.equal(scoreAnswer(low, 'wrong').life, 50);
  assert.equal(scoreAnswer(newScore(), 'right').life, 100);
});

test('vida cai com o tempo de espera e para em zero, que encerra a partida', () => {
  const s = drainLife(newScore(), 10);
  assert.equal(s.life, 100 - 10 * LIFE.drainPerSec);
  assert.equal(s.over, false);
  const end = drainLife(s, 1000);
  assert.equal(end.life, 0);
  assert.equal(end.over, true);
});

test('depois do fim de jogo os pontos e o bônus ficam parados (treino)', () => {
  const over = {...play(['right', 'right']), life: 0, over: true};
  assert.deepEqual(scoreAnswer(over, 'right'), over);
});

test('bonusProgress: fração até o próximo bônus; cheia no máximo', () => {
  assert.equal(bonusProgress(play(['right', 'right'])), 2 / 5);
  assert.equal(bonusProgress(play(Array(40).fill('right'))), 1);
});
