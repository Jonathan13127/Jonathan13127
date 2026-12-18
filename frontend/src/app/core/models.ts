export interface User {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export type Difficulty = 'facile' | 'moyen' | 'difficile' | 'expert';

export const DIFFICULTIES: readonly Difficulty[] = ['facile', 'moyen', 'difficile', 'expert'];

export interface CaseFile {
  id: string;
  slug: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
}

export type GameMode = 'solo' | 'coop';
export type GameStatus = 'lobby' | 'en_cours' | 'resolue' | 'echouee';

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  lobby: 'En attente de joueurs',
  en_cours: 'En cours',
  resolue: 'Résolue',
  echouee: 'Échouée',
};

export interface GameSession {
  id: string;
  mode: GameMode;
  status: GameStatus;
  joinCode: string | null;
  createdAt: string;
  caseFile: CaseFile;
  host: User;
  players: User[];
}
