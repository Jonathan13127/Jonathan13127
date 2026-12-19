import type { IsoDate, PlayerSummary } from './api.js';

/** Namespace Socket.IO des parties. */
export const GAMES_NAMESPACE = '/games';

/** Messages échangés sur le namespace des parties. */
export const GameSocketEvent = {
  /** Client → serveur : suivre une partie (`{ gameId }`, réponse SubscribeAck). */
  Subscribe: 'game:subscribe',
  /** Client → serveur : ne plus suivre une partie (`{ gameId }`). */
  Unsubscribe: 'game:unsubscribe',
  /** Serveur → client : il s'est passé quelque chose dans la partie (GameUpdate). */
  Update: 'game:update',
  /** Serveur → client : joueurs connectés à la partie (GamePresence). */
  Presence: 'game:presence',
} as const;
export type GameSocketEvent =
  (typeof GameSocketEvent)[keyof typeof GameSocketEvent];

export const GameUpdateType = {
  PlayerJoined: 'PlayerJoined',
  Started: 'Started',
  StepSolved: 'StepSolved',
  WrongAnswer: 'WrongAnswer',
  HintUsed: 'HintUsed',
  Abandoned: 'Abandoned',
  /** Partie fermée par le back-office (dossier rouvert en écriture). */
  Closed: 'Closed',
} as const;
export type GameUpdateType =
  (typeof GameUpdateType)[keyof typeof GameUpdateType];

export interface GameUpdate {
  gameId: string;
  type: GameUpdateType;
  /** Joueur à l'origine ; null pour une action du back-office. */
  actor: PlayerSummary | null;
  at: IsoDate;
  /** Étape concernée (StepSolved, WrongAnswer, HintUsed). */
  position?: number;
  /** Réponse proposée (WrongAnswer). */
  answer?: string;
  /** Texte de l'indice (HintUsed), partagé avec toute l'équipe. */
  hint?: string | null;
  /** Dernière étape résolue : la partie est gagnée (StepSolved). */
  finished?: boolean;
}

export interface GamePresence {
  gameId: string;
  /** Identifiants des joueurs connectés. */
  online: string[];
}

export interface SubscribeInput {
  gameId: string;
}

export type SubscribeAck = { ok: true } | { ok: false; error: string };
