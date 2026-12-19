import { Role } from './roles.js';

export const Difficulty = {
  Easy: 'facile',
  Medium: 'moyen',
  Hard: 'difficile',
  Expert: 'expert',
} as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];

export const DIFFICULTIES: readonly Difficulty[] = Object.values(Difficulty);

/** Nombre maximum de joueurs dans une partie. */
export const MAX_PLAYERS = 4;

/** Cycle de vie d'un dossier (enquête). Valeur stockée en base. */
export const CaseStatus = {
  /** Le scénariste écrit : seul état où le contenu est modifiable. */
  Draft: 'EnEcriture',
  /** Soumis : un relecteur l'approuve (il passe inactif) ou le renvoie en écriture. */
  InReview: 'EnRelecture',
  /** Publié : visible et jouable par les joueurs. */
  Active: 'Active',
  /**
   * Approuvé mais hors catalogue : l'admin le publie quand il le décide.
   * Un dossier retiré du catalogue revient ici ; ses parties déjà lancées continuent.
   */
  Inactive: 'Inactive',
} as const;
export type CaseStatus = (typeof CaseStatus)[keyof typeof CaseStatus];

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  [CaseStatus.Draft]: "En cours d'écriture",
  [CaseStatus.InReview]: 'En attente de relecture',
  [CaseStatus.Active]: 'Active',
  [CaseStatus.Inactive]: 'Inactive',
};

/**
 * Transitions autorisées et rôles qui peuvent les faire.
 * Toute transition absente de cette table est refusée.
 */
export const CASE_TRANSITIONS: Record<
  CaseStatus,
  Partial<Record<CaseStatus, readonly Role[]>>
> = {
  [CaseStatus.Draft]: {
    [CaseStatus.InReview]: [Role.Scenarist, Role.Editor, Role.Admin],
  },
  [CaseStatus.InReview]: {
    // Renvoi en écriture : retrait par le scénariste ou refus du relecteur.
    [CaseStatus.Draft]: [
      Role.Scenarist,
      Role.Reviewer,
      Role.Editor,
      Role.Admin,
    ],
    // Approbation : le dossier est prêt mais pas encore publié.
    [CaseStatus.Inactive]: [Role.Reviewer, Role.Editor, Role.Admin],
  },
  [CaseStatus.Active]: {
    [CaseStatus.Inactive]: [Role.Admin],
  },
  [CaseStatus.Inactive]: {
    // Publication (ou republication) : seul l'admin met en ligne.
    [CaseStatus.Active]: [Role.Admin],
    // Réouverture pour retravailler le dossier (il repassera en relecture).
    [CaseStatus.Draft]: [Role.Scenarist, Role.Editor, Role.Admin],
  },
};

/**
 * Statuts vers lesquels `role` peut faire passer un dossier au statut `from`.
 * `role` est le rôle sur ce dossier (voir roleOnCase) ; null : aucun.
 */
export function allowedTransitions(
  from: CaseStatus,
  role: Role | null,
): CaseStatus[] {
  if (!role) return [];
  return (Object.keys(CASE_TRANSITIONS[from]) as CaseStatus[]).filter(
    (to) => CASE_TRANSITIONS[from][to]?.includes(role) ?? false,
  );
}

/** Statuts depuis lesquels un dossier peut être supprimé. */
export const DELETABLE_STATUSES: readonly CaseStatus[] = [
  CaseStatus.Draft,
  CaseStatus.Inactive,
];
