// Pontos, bônus e vida do jogo Music, medidos no LingoClip/LyricsTraining em 19/12.

/** Acerto vale base × bônus; o bônus sobe 1 a cada `streakStep` acertos seguidos, até `maxMultiplier`. */
export const SCORE = {base: 10, retry: 5, streakStep: 5, maxMultiplier: 4, perfectVerse: 20};

/** Vida em %: cai só enquanto a música espera uma resposta; cada acerto devolve um pouco. */
export const LIFE = {drainPerSec: 1.6, rightGain: 2};

/** @typedef {{points: number, streak: number, maxStreak: number, perfect: number, multiplier: number, life: number, over: boolean}} Score */

/** @returns {Score} */
export const newScore = () => ({points: 0, streak: 0, maxStreak: 0, perfect: 0, multiplier: 1, life: 100, over: false});

/**
 * Aplica uma resposta. `right` = acerto de primeira; `retry` = acerto depois de errar a mesma lacuna
 * (metade, sem bônus); `wrong` e `skip` zeram a sequência. Depois do fim de jogo nada muda (treino).
 * @param {Score} s
 * @param {'right' | 'retry' | 'wrong' | 'skip'} kind
 * @returns {Score}
 */
export function scoreAnswer(s, kind) {
  if (s.over) return s;
  if (kind === 'right') {
    const streak = s.streak + 1;
    return {
      ...s,
      points: s.points + SCORE.base * s.multiplier,
      streak,
      maxStreak: Math.max(s.maxStreak, streak),
      multiplier: Math.min(SCORE.maxMultiplier, 1 + Math.floor(streak / SCORE.streakStep)),
      life: Math.min(100, s.life + LIFE.rightGain),
    };
  }
  if (kind === 'retry') return {...s, points: s.points + SCORE.retry, streak: 0, multiplier: 1, life: Math.min(100, s.life + LIFE.rightGain)};
  return {...s, streak: 0, multiplier: 1};
}

/** Tira vida pelo tempo de espera (segundos); em zero a partida acaba. */
export function drainLife(s, seconds) {
  if (s.over) return s;
  const life = Math.max(0, Math.round((s.life - seconds * LIFE.drainPerSec) * 1000) / 1000);
  return {...s, life, over: life === 0};
}

/** Quanto do anel do bônus está cheio (0–1). */
export const bonusProgress = s => (s.multiplier >= SCORE.maxMultiplier ? 1 : (s.streak % SCORE.streakStep) / SCORE.streakStep);

/** Verso com todas as lacunas certas de primeira: +20 e conta para o resultado. */
export const perfectVerse = s => (s.over ? s : {...s, points: s.points + SCORE.perfectVerse, perfect: s.perfect + 1});

const CHEERS = {3: 'Boa!', 5: 'Mandou bem!', 10: 'Em chamas!', 15: 'Imparável!', 20: 'Lendário!', 30: 'Ouvido de ouro!'};
/** Frase de incentivo nos marcos da sequência de acertos; null fora deles. */
export const cheer = streak => CHEERS[streak] ?? null;

/** Nota da partida pela porcentagem de acerto (0–1). */
export function rank(accuracy) {
  if (accuracy >= 0.95) return {grade: 'S', stars: 3};
  if (accuracy >= 0.85) return {grade: 'A', stars: 3};
  if (accuracy >= 0.7) return {grade: 'B', stars: 2};
  if (accuracy >= 0.5) return {grade: 'C', stars: 1};
  return {grade: 'D', stars: 0};
}

/** Nível pelo XP total (soma dos pontos de todas as partidas): o nível n pede 100 × n XP para passar. */
export function levelFromXp(xp) {
  let level = 1, into = Math.max(0, Math.floor(xp));
  while (into >= 100 * level) { into -= 100 * level; level++; }
  return {level, into, need: 100 * level};
}
