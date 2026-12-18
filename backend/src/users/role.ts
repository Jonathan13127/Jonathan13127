export enum Role {
  User = 'user',
  Premium = 'premium',
  Admin = 'admin',
  Scenarist = 'scenariste',
  Reviewer = 'relecteur',
}

/** Rôles qui voient le contenu premium. */
export function canAccessPremium(role: Role): boolean {
  return role !== Role.User;
}

/** Rôles qui créent et modifient les enquêtes. */
export function canEditContent(role: Role): boolean {
  return role === Role.Scenarist || role === Role.Admin;
}

/** Rôles du back-office : voient les enquêtes non publiées et leur historique. */
export function isStaff(role: Role): boolean {
  return canEditContent(role) || role === Role.Reviewer;
}
