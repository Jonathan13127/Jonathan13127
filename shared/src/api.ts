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
  stepCount: number;
  /** Premium et l'utilisateur n'y a pas accès. */
  locked: boolean;
  /** Coop autorisée pour cette enquête (réglage de l'enquête seul). */
  coopEnabled: boolean;
  /** Coop proposée : réglage global, réglage de l'enquête et 2 joueurs ou plus. */
  coopAvailable: boolean;
}

// ---------- Étapes et médias ----------

/** Étape côté joueur : sans les réponses. */
export interface PlayerStep {
  id: string;
  position: number;
  title: string;
  briefing: string;
  question: string;
  hasHint: boolean;
}

/** Étape côté studio : complète. */
export interface StudioStep extends PlayerStep {
  acceptedAnswers: string[];
  hint: string | null;
}

export interface AssetView {
  id: string;
  /** null : média commun à toute l'enquête. */
  stepId: string | null;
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
  /** Étape visée : évite qu'une réponse tardive valide l'étape suivante en coop. */
  position: number;
  answer: string;
}

export interface GameProgress {
  current: number;
  total: number;
  percent: number;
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
  hintsUsed: number;
  progress: GameProgress;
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

/** Étape débloquée dans une partie, avec qui l'a résolue. */
export interface DossierStep extends PlayerStep {
  solved: boolean;
  solvedBy: PlayerSummary | null;
  solvedAt: IsoDate | null;
}

/** Ce que l'équipe voit : étapes débloquées et leurs médias. */
export interface Dossier {
  steps: DossierStep[];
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
  stepsSolvedByMe: number;
  casesSolved: number;
  averageSolveMinutes: number | null;
  solvedByDifficulty: Record<Difficulty, number>;
}

export interface Dashboard {
  stats: DashboardStats;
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
}

export interface StepInput {
  title: string;
  briefing?: string;
  question: string;
  acceptedAnswers: string[];
  hint?: string | null;
}

export interface ReorderStepsInput {
  stepIds: string[];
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
  /** Étape à laquelle rattacher le média ; absent = commun à toute l'enquête. */
  stepId?: string;
  title?: string;
}

export interface UpdateAssetInput {
  title?: string;
  /** null = commun à toute l'enquête. */
  stepId?: string | null;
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
  stepCount: number;
  assetCount: number;
  updatedAt: IsoDate;
}

export interface StudioCaseDetail extends StudioCase {
  /** Statuts vers lesquels l'utilisateur courant peut faire passer le dossier. */
  allowedTransitions?: CaseStatus[];
  steps: StudioStep[];
  assets: AssetView[];
}

// ---------- Paramètres ----------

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
