/** Rôles des comptes. La valeur est stockée en base : ne pas la renommer. */
export const Role = {
  User: 'user',
  Premium: 'premium',
  Admin: 'admin',
  Scenarist: 'scenariste',
  Reviewer: 'relecteur',
  /** Scénariste et relecteur à la fois : écrit, soumet et relit. */
  Editor: 'editeur',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const ROLE_LABELS: Record<Role, string> = {
  [Role.User]: 'Utilisateur',
  [Role.Premium]: 'Premium',
  [Role.Admin]: 'Admin',
  [Role.Scenarist]: 'Scénariste',
  [Role.Reviewer]: 'Relecteur',
  [Role.Editor]: 'Éditeur',
};

export const ROLES: readonly Role[] = Object.values(Role);

/** Rôles qui voient le contenu premium. */
export function canAccessPremium(role: Role): boolean {
  return role !== Role.User;
}

/** Rôles qui créent et modifient les enquêtes. */
export function canEditContent(role: Role): boolean {
  return role === Role.Scenarist || role === Role.Editor || role === Role.Admin;
}

/**
 * Rôle avec lequel `role` agit sur un dossier, selon qu'il en est auteur.
 * Hors de ses dossiers, un scénariste n'a aucun droit (null) et un éditeur
 * n'est que relecteur. Admins et relecteurs agissent sur tous les dossiers.
 */
export function roleOnCase(role: Role, isAuthor: boolean): Role | null {
  if (isAuthor || role === Role.Admin || role === Role.Reviewer) return role;
  return role === Role.Editor ? Role.Reviewer : null;
}

/** Rôles du back-office : voient les enquêtes non publiées et leur historique. */
export function isStaff(role: Role): boolean {
  return canEditContent(role) || role === Role.Reviewer;
}
