/**
 * Contrat de l'API : corps des requêtes (`…Input`) et des réponses.
 * Les dates circulent en JSON au format ISO 8601 (chaînes).
 */
import type { AssetKind, AssetStatus } from './assets.js';
import type { AuditEvent, AuditTargetType } from './audit.js';
import type { CaseStatus, Difficulty } from './cases.js';
import type { GameMode, GameStatus } from './games.js';
import type { Role } from './roles.js';

/** Date ISO 8601, ex. « 2026-12-19T10:30:00.000Z ». */
export type IsoDate = string;

// ---------- Comptes ----------

/** Utilisateur tel que l'API l'expose (jamais le hash du mot de passe). */
export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: IsoDate;
}

/** Version réduite pour les coéquipiers (sans e-mail). */
export interface PlayerSummary {
  id: string;
  displayName: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

export interface SetRoleInput {
  role: Role;
}

// ---------- Catalogue ----------

/** Fiche d'enquête visible dans le catalogue. */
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
  /** Premium et l'utilisateur n'y a pas accès. */
  locked: boolean;
  /** Coop autorisée pour cette enquête (réglage de l'enquête seul). */
  coopEnabled: boolean;
  /** Coop proposée : réglage global, réglage de l'enquête et 2 joueurs ou plus. */
  coopAvailable: boolean;
}

// ---------- Médias ----------

export interface AssetView {
  id: string;
  kind: AssetKind;
  mimeType: string;
  size: number;
  title: string;
  originalName: string;
  status: AssetStatus;
  /** URL présignée à durée limitée (null si pas encore envoyé). */
  url: string | null;
}

// ---------- Parties ----------

export interface CreateGameInput {
  caseId: string;
  mode: GameMode;
}

export interface JoinGameInput {
  code: string;
}

export interface AnswerInput {
  answer: string;
}

export interface GameView {
  id: string;
  mode: GameMode;
  status: GameStatus;
  joinCode: string | null;
  isHost: boolean;
  maxPlayers: number;
  createdAt: IsoDate;
  updatedAt: IsoDate;
  startedAt: IsoDate | null;
  completedAt: IsoDate | null;
  /** L'indice a été demandé (une fois pour toute l'équipe). */
  hintUsed: boolean;
  /** Mauvaises réponses données par l'équipe. */
  wrongAttempts: number;
  /** Joueur qui a trouvé la bonne réponse (partie résolue). */
  solvedBy: PlayerSummary | null;
  /** Points gagnés par l'utilisateur courant dans cette partie (partie résolue). */
  myPoints: number | null;
  caseFile: {
    id: string;
    title: string;
    difficulty: Difficulty;
    isPremium: boolean;
    minPlayers: number;
    estimatedMinutes: number;
  };
  host: PlayerSummary;
  players: PlayerSummary[];
}

/**
 * Ce que l'équipe voit dès le début de la partie : tout le dossier
 * (texte et médias) et l'unique question à résoudre, sans les réponses.
 */
export interface Dossier {
  briefing: string;
  question: string;
  hasHint: boolean;
  /** Texte de l'indice s'il a déjà été demandé, sinon null. */
  hint: string | null;
  /** Réponse de référence (première réponse acceptée), révélée une fois l'enquête résolue. */
  solution: string | null;
  assets: AssetView[];
}

export interface HintResult {
  hint: string | null;
}

export interface AnswerResult {
  correct: boolean;
  game: GameView;
}

export interface DashboardStats {
  gamesPlayed: number;
  gamesSolved: number;
  gamesInProgress: number;
  gamesAbandoned: number;
  coopGames: number;
  /** Parties où c'est moi qui ai donné la bonne réponse. */
  solvedByMe: number;
  casesSolved: number;
  averageSolveMinutes: number | null;
  solvedByDifficulty: Record<Difficulty, number>;
}

/** Ligne d'historique des points, tirée du journal d'audit. */
export interface ScoreEntry {
  at: IsoDate;
  gameId: string;
  caseId: string;
  caseTitle: string;
  mode: GameMode;
  difficulty: Difficulty;
  points: number;
  /** Ce joueur a envoyé la bonne réponse. */
  answerer: boolean;
  elapsedMinutes: number;
  estimatedMinutes: number;
}

export interface PlayerScores {
  solo: number;
  coop: number;
  total: number;
  /** Plus récentes d'abord. */
  history: ScoreEntry[];
}

export interface Dashboard {
  stats: DashboardStats;
  scores: PlayerScores;
  active: GameView[];
  history: GameView[];
}

// ---------- Studio ----------

export interface CaseInput {
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  isPremium?: boolean;
  /** Texte du dossier présenté aux joueurs au lancement de la partie. */
  briefing?: string;
  /** Question unique posée aux joueurs. Requise pour la relecture. */
  question?: string;
  /** Au moins une réponse requise pour la relecture ; jamais envoyées aux joueurs. */
  acceptedAnswers?: string[];
  hint?: string | null;
}

export interface ChangeStatusInput {
  status: CaseStatus;
  /** Motif (ex. remarques du relecteur), conservé dans l'historique. */
  comment?: string;
}

export interface UploadRequestInput {
  fileName: string;
  mimeType: string;
  size: number;
  title?: string;
}

export interface UpdateAssetInput {
  title?: string;
}

/** Réponse à une demande d'envoi : le navigateur envoie le fichier à `uploadUrl`. */
export interface UploadTicket {
  asset: AssetView;
  uploadUrl: string;
  /** En-têtes à envoyer avec le PUT. */
  uploadHeaders: Record<string, string>;
}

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
  coopEnabled: boolean;
  /** Question et au moins une réponse saisies. */
  hasQuestion: boolean;
  assetCount: number;
  /** Seuls les auteurs (et les admins) modifient le dossier. */
  authors: PlayerSummary[];
  updatedAt: IsoDate;
}

export interface StudioCaseDetail extends StudioCase {
  /** Statuts vers lesquels l'utilisateur courant peut faire passer le dossier. */
  allowedTransitions?: CaseStatus[];
  /** L'utilisateur courant peut modifier le contenu et les auteurs (statut mis à part). */
  canEdit?: boolean;
  briefing: string;
  question: string;
  acceptedAnswers: string[];
  hint: string | null;
  assets: AssetView[];
}

// ---------- Paramètres ----------

/** Ajout d'un co-auteur, désigné par l'e-mail de son compte. */
export interface AddAuthorInput {
  email: string;
}

/** Réglages d'une enquête, modifiables par un admin quel que soit son statut. */
export interface CaseSettingsInput {
  coopEnabled?: boolean;
}

// ---------- Historique ----------

export interface AuditQueryInput {
  targetType?: AuditTargetType;
  targetId?: string;
  event?: AuditEvent;
  actorId?: string;
  /** Date ISO 8601 incluse. */
  from?: IsoDate;
  to?: IsoDate;
  /** 1 à 200, 50 par défaut. */
  limit?: number;
  offset?: number;
}

export interface AuditActorView {
  /** null : action du système (démarrage…). */
  id: string | null;
  name: string;
  email: string | null;
  role: Role | null;
}

export interface AuditEntryView {
  id: number;
  occurredAt: IsoDate;
  event: AuditEvent;
  eventLabel: string;
  targetType: AuditTargetType;
  /** UUID du dossier ou du compte ; clé du paramètre pour un paramètre. */
  targetId: string;
  targetLabel: string | null;
  actor: AuditActorView;
  details: Record<string, unknown> | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}
