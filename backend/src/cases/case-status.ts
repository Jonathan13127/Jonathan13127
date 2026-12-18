import { Role } from '../users/role.js';

/** Cycle de vie d'un dossier (enquête). */
export enum CaseStatus {
  /** Le scénariste écrit : seul état où le contenu est modifiable. */
  Draft = 'en_ecriture',
  /** Soumis : un relecteur l'approuve (activation) ou le renvoie en écriture. */
  InReview = 'en_relecture',
  /** Publié : visible et jouable par les joueurs. */
  Active = 'active',
  /** Retiré du catalogue ; les parties déjà lancées continuent. */
  Inactive = 'inactive',
}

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
    [CaseStatus.InReview]: [Role.Scenarist, Role.Admin],
  },
  [CaseStatus.InReview]: {
    // Renvoi en écriture : retrait par le scénariste ou refus du relecteur.
    [CaseStatus.Draft]: [Role.Scenarist, Role.Reviewer, Role.Admin],
    [CaseStatus.Active]: [Role.Reviewer, Role.Admin],
  },
  [CaseStatus.Active]: {
    [CaseStatus.Inactive]: [Role.Admin],
  },
  [CaseStatus.Inactive]: {
    [CaseStatus.Active]: [Role.Admin],
    // Réouverture pour retravailler le dossier (il repassera en relecture).
    [CaseStatus.Draft]: [Role.Scenarist, Role.Admin],
  },
};

export function allowedTransitions(from: CaseStatus, role: Role): CaseStatus[] {
  return Object.entries(CASE_TRANSITIONS[from])
    .filter(([, roles]) => roles.includes(role))
    .map(([to]) => to as CaseStatus);
}

/** Statuts depuis lesquels un dossier peut être supprimé. */
export const DELETABLE_STATUSES: readonly CaseStatus[] = [
  CaseStatus.Draft,
  CaseStatus.Inactive,
];
