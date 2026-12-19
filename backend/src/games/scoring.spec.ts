import { describe, expect, it } from 'vitest';
import {
  computeScore,
  Difficulty,
  GameMode,
  maxPoints,
  timeFactor,
} from '@enquetes/shared';

const score = (
  difficulty: Difficulty,
  estimatedMinutes: number,
  elapsedMinutes: number,
  mode: GameMode = GameMode.Solo,
  answerer = true,
) =>
  computeScore({ difficulty, estimatedMinutes, elapsedMinutes, mode, answerer })
    .points;

describe('barème des points', () => {
  it('enquête facile de 30 min résolue en 10 min en solo : 100 pts', () => {
    expect(score(Difficulty.Easy, 30, 10)).toBe(100);
    expect(score(Difficulty.Easy, 30, 3)).toBe(100);
  });

  it('enquête difficile de 4 h résolue en 1 h : 300 solo, 150 coop, 225 pour qui répond', () => {
    expect(score(Difficulty.Hard, 240, 60)).toBe(300);
    expect(score(Difficulty.Hard, 240, 60, GameMode.Coop, false)).toBe(150);
    expect(score(Difficulty.Hard, 240, 60, GameMode.Coop, true)).toBe(225);
  });

  it('pas de bonus de réponse en solo', () => {
    expect(score(Difficulty.Medium, 45, 5, GameMode.Solo, true)).toBe(200);
  });

  it('dégressif avec le temps, jamais sous 10 %', () => {
    expect(timeFactor(1 / 3)).toBe(1);
    expect(timeFactor(1)).toBe(0.5);
    expect(timeFactor(2)).toBeCloseTo(0.3);
    expect(timeFactor(3)).toBeCloseTo(0.1);
    expect(timeFactor(50)).toBe(0.1);
    // Facile 30 min : 30 min → 50 pts, 1 h → 30 pts, 1 jour → 10 pts.
    expect(score(Difficulty.Easy, 30, 30)).toBe(50);
    expect(score(Difficulty.Easy, 30, 60)).toBe(30);
    expect(score(Difficulty.Easy, 30, 24 * 60)).toBe(10);
  });

  it('plus on va vite, plus on gagne', () => {
    let previous = Infinity;
    for (let minutes = 0; minutes <= 200; minutes += 5) {
      const points = score(Difficulty.Expert, 60, minutes);
      expect(points).toBeLessThanOrEqual(previous);
      previous = points;
    }
  });

  it('maximum par enquête', () => {
    expect(maxPoints(Difficulty.Expert)).toEqual({
      solo: 400,
      coop: 200,
      coopAnswerer: 300,
    });
  });
});
