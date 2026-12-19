import { Difficulty } from './cases.js';
import { GameMode } from './games.js';

/**
 * Barème des points, calculé à la résolution d'une enquête.
 *
 * 1. Base selon la difficulté (BASE_POINTS) : points d'une résolution rapide en solo.
 * 2. Facteur temps selon le ratio temps passé / durée estimée de l'enquête
 *    (timeFactor) : 100 % jusqu'au tiers de la durée estimée, puis dégressif,
 *    jamais moins de 10 % : une victoire rapporte toujours quelque chose.
 * 3. Coop : chaque joueur reçoit la moitié des points solo (COOP_SHARE), le
 *    joueur qui envoie la bonne réponse 50 % de plus (ANSWERER_BONUS).
 *
 * Exemples : enquête facile (30 min) résolue en 10 min en solo : 100 pts.
 * Enquête difficile (4 h) résolue en 1 h : 300 pts en solo ; en coop 150 pts
 * par joueur et 225 pts pour celui qui donne la réponse.
 */
export const BASE_POINTS: Record<Difficulty, number> = {
  [Difficulty.Easy]: 100,
  [Difficulty.Medium]: 200,
  [Difficulty.Hard]: 300,
  [Difficulty.Expert]: 400,
};

/** Part des points solo reçue par chaque joueur en coop. */
export const COOP_SHARE = 0.5;

/** Bonus du joueur qui envoie la bonne réponse en coop (+50 %). */
export const ANSWERER_BONUS = 0.5;

/**
 * Courbe du facteur temps : points (ratio temps passé / durée estimée,
 * facteur), reliés en ligne droite. Au-delà du dernier point, le facteur reste
 * au minimum.
 */
export const TIME_CURVE: readonly (readonly [number, number])[] = [
  [1 / 3, 1],
  [1, 0.5],
  [3, 0.1],
];

/** Facteur temps entre 0,1 et 1 pour un ratio temps passé / durée estimée. */
export function timeFactor(ratio: number): number {
  const [first] = TIME_CURVE;
  if (ratio <= first[0]) return first[1];
  for (let i = 1; i < TIME_CURVE.length; i++) {
    const [x0, y0] = TIME_CURVE[i - 1];
    const [x1, y1] = TIME_CURVE[i];
    if (ratio <= x1) return y0 + ((ratio - x0) / (x1 - x0)) * (y1 - y0);
  }
  return TIME_CURVE[TIME_CURVE.length - 1][1];
}

export interface ScoreInput {
  difficulty: Difficulty;
  /** Durée estimée de l'enquête, en minutes. */
  estimatedMinutes: number;
  /** Temps passé entre le lancement et la bonne réponse, en minutes. */
  elapsedMinutes: number;
  mode: GameMode;
  /** Ce joueur a envoyé la bonne réponse (bonus en coop seulement). */
  answerer: boolean;
}

export interface ScoreBreakdown {
  basePoints: number;
  /** Temps passé / durée estimée. */
  ratio: number;
  timeFactor: number;
  /** 1 en solo, COOP_SHARE en coop. */
  modeFactor: number;
  /** 1 + ANSWERER_BONUS pour le joueur qui répond en coop, sinon 1. */
  answererFactor: number;
  points: number;
}

/** Points gagnés par un joueur à la résolution, avec le détail du calcul. */
export function computeScore(input: ScoreInput): ScoreBreakdown {
  const basePoints = BASE_POINTS[input.difficulty];
  const ratio = Math.max(0, input.elapsedMinutes) / Math.max(1, input.estimatedMinutes);
  const factor = timeFactor(ratio);
  const coop = input.mode === GameMode.Coop;
  const modeFactor = coop ? COOP_SHARE : 1;
  const answererFactor = coop && input.answerer ? 1 + ANSWERER_BONUS : 1;
  return {
    basePoints,
    ratio: Math.round(ratio * 100) / 100,
    timeFactor: Math.round(factor * 100) / 100,
    modeFactor,
    answererFactor,
    points: Math.round(basePoints * factor * modeFactor * answererFactor),
  };
}

/** Points maximum d'une enquête : solo, coéquipier en coop, auteur de la réponse en coop. */
export function maxPoints(difficulty: Difficulty) {
  const base = BASE_POINTS[difficulty];
  return {
    solo: base,
    coop: Math.round(base * COOP_SHARE),
    coopAnswerer: Math.round(base * COOP_SHARE * (1 + ANSWERER_BONUS)),
  };
}
