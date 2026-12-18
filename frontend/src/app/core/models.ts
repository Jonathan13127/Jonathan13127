export type Role = 'user' | 'premium' | 'admin' | 'scenariste' | 'relecteur';

export const ROLE_LABELS: Record<Role, string> = {
  user: 'Utilisateur',
  premium: 'Premium',
  admin: 'Admin',
  scenariste: 'Scénariste',
  relecteur: 'Relecteur',
};

export const ROLES = Object.keys(ROLE_LABELS) as Role[];

export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
}

export interface Player {
  id: string;
  displayName: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export type Difficulty = 'facile' | 'moyen' | 'difficile' | 'expert';

export const DIFFICULTIES: readonly Difficulty[] = ['facile', 'moyen', 'difficile', 'expert'];

export const MAX_PLAYERS = 4;

export interface CaseSummary {
  id: string;
  slug: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  isPremium: boolean;
  stepCount: number;
  /** Premium et l'utilisateur n'y a pas accès. */
  locked: boolean;
}

export type GameMode = 'solo' | 'coop';
export type GameStatus = 'lobby' | 'en_cours' | 'resolue' | 'abandonnee';

export const GAME_STATUS_LABELS: Record<GameStatus, string> = {
  lobby: 'En attente de joueurs',
  en_cours: 'En cours',
  resolue: 'Résolue',
  abandonnee: 'Abandonnée',
};

export interface GameView {
  id: string;
  mode: GameMode;
  status: GameStatus;
  joinCode: string | null;
  isHost: boolean;
  maxPlayers: number;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
  hintsUsed: number;
  progress: { current: number; total: number; percent: number };
  caseFile: {
    id: string;
    title: string;
    difficulty: Difficulty;
    isPremium: boolean;
    minPlayers: number;
    estimatedMinutes: number;
  };
  host: Player;
  players: Player[];
}

export type AssetKind = 'image' | 'video' | 'text';

export interface Asset {
  id: string;
  stepId: string | null;
  kind: AssetKind;
  mimeType: string;
  size: number;
  title: string;
  originalName: string;
  status: 'pending' | 'ready';
  /** URL présignée à durée limitée (null si pas encore envoyé). */
  url: string | null;
}

export interface PlayerStep {
  id: string;
  position: number;
  title: string;
  briefing: string;
  question: string;
  hasHint: boolean;
  solved: boolean;
  solvedBy: Player | null;
  solvedAt: string | null;
}

export interface Dossier {
  steps: PlayerStep[];
  assets: Asset[];
}

export interface AnswerResult {
  correct: boolean;
  game: GameView;
}

export interface Dashboard {
  stats: {
    gamesPlayed: number;
    gamesSolved: number;
    gamesInProgress: number;
    gamesAbandoned: number;
    coopGames: number;
    stepsSolvedByMe: number;
    casesSolved: number;
    averageSolveMinutes: number | null;
    solvedByDifficulty: Record<Difficulty, number>;
  };
  active: GameView[];
  history: GameView[];
}

// ---------- Studio ----------

/** Cycle de vie d'un dossier (voir CASE_TRANSITIONS côté API). */
export type CaseStatus = 'en_ecriture' | 'en_relecture' | 'active' | 'inactive';

export interface StudioCase {
  id: string;
  slug: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  isPremium: boolean;
  status: CaseStatus;
  statusLabel: string;
  stepCount: number;
  assetCount: number;
  updatedAt: string;
}

export interface StudioStep {
  id: string;
  position: number;
  title: string;
  briefing: string;
  question: string;
  acceptedAnswers: string[];
  hint: string | null;
  hasHint: boolean;
}

export interface StudioCaseDetail extends StudioCase {
  /** Statuts vers lesquels l'utilisateur courant peut faire passer le dossier. */
  allowedTransitions?: CaseStatus[];
  steps: StudioStep[];
  assets: Asset[];
}

export type CaseInput = Pick<
  StudioCase,
  | 'title'
  | 'summary'
  | 'difficulty'
  | 'minPlayers'
  | 'maxPlayers'
  | 'estimatedMinutes'
  | 'isPremium'
>;

export type StepInput = Pick<
  StudioStep,
  'title' | 'briefing' | 'question' | 'acceptedAnswers' | 'hint'
>;

/** Types acceptés par le stockage (doit correspondre au backend). */
export const ACCEPTED_FILE_TYPES: Record<string, { label: string; maxMb: number }> = {
  'image/png': { label: 'PNG', maxMb: 20 },
  'image/jpeg': { label: 'JPEG', maxMb: 20 },
  'image/webp': { label: 'WebP', maxMb: 20 },
  'video/mp4': { label: 'MP4', maxMb: 1024 },
  'video/webm': { label: 'WebM', maxMb: 1024 },
  'text/plain': { label: 'TXT', maxMb: 2 },
  'text/markdown': { label: 'Markdown', maxMb: 2 },
};
