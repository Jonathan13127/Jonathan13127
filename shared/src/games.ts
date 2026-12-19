export const GameMode = {
  Solo: 'solo',
  Coop: 'coop',
} as const;
export type GameMode = (typeof GameMode)[keyof typeof GameMode];

/** État d'une partie. Valeur stockée en base. */
export const GameStatus = {
  Lobby: 'lobby',
  InProgress: 'en_cours',
  Solved: 'resolue',
  Abandoned: 'abandonnee',
} as const;
export type GameStatus = (typeof GameStatus)[keyof typeof GameStatus];

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  [GameStatus.Lobby]: 'En attente de joueurs',
  [GameStatus.InProgress]: 'En cours',
  [GameStatus.Solved]: 'Résolue',
  [GameStatus.Abandoned]: 'Abandonnée',
};

/** Longueur du code à partager pour rejoindre une partie coop. */
export const JOIN_CODE_LENGTH = 6;
