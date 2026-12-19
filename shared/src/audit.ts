/** Événements journalisés. La valeur est stockée en base : ne pas la renommer. */
export const AuditEvent = {
  CaseCreated: 'dossier.creation',
  CaseUpdated: 'dossier.mise_a_jour',
  CaseStatusChanged: 'dossier.changement_statut',
  CaseDeleted: 'dossier.suppression',
  AccountCreated: 'compte.creation',
  RoleChanged: 'compte.changement_role',
  AccountDeleted: 'compte.suppression',
  /** Points gagnés par un joueur à la résolution d'une enquête (cible : le joueur). */
  PointsAwarded: 'compte.points',
  SettingChanged: 'parametre.modification',
} as const;
export type AuditEvent = (typeof AuditEvent)[keyof typeof AuditEvent];

/** Nature de l'objet concerné par un événement. */
export const AuditTargetType = {
  Case: 'dossier',
  Account: 'compte',
  /** Paramètre global ; targetId est la clé du paramètre. */
  Setting: 'parametre',
} as const;
export type AuditTargetType =
  (typeof AuditTargetType)[keyof typeof AuditTargetType];

export const AUDIT_EVENT_LABELS: Record<AuditEvent, string> = {
  [AuditEvent.CaseCreated]: 'Création de dossier',
  [AuditEvent.CaseUpdated]: 'Mise à jour de dossier',
  [AuditEvent.CaseStatusChanged]: 'Changement de statut',
  [AuditEvent.CaseDeleted]: 'Suppression de dossier',
  [AuditEvent.AccountCreated]: 'Création de compte',
  [AuditEvent.RoleChanged]: 'Changement de rôle',
  [AuditEvent.AccountDeleted]: 'Suppression de compte',
  [AuditEvent.PointsAwarded]: 'Points gagnés',
  [AuditEvent.SettingChanged]: 'Changement de paramètre',
};

export function targetTypeOf(event: AuditEvent): AuditTargetType {
  if (event.startsWith('dossier.')) return AuditTargetType.Case;
  if (event.startsWith('parametre.')) return AuditTargetType.Setting;
  return AuditTargetType.Account;
}

/**
 * Détail d'une mise à jour de dossier (champ `details.action`), pour savoir
 * ce qui a changé : texte de l'enquête (question comprise), média…
 * D'anciennes entrées peuvent porter `etape.*` (étapes supprimées depuis).
 */
export const CaseChange = {
  Info: 'infos',
  AssetAdded: 'media.ajout',
  AssetUpdated: 'media.modification',
  AssetRemoved: 'media.suppression',
  /** Réglage d'exploitation (ex. coop activée), modifiable par un admin. */
  Settings: 'parametres',
  /** Ajout ou retrait d'un auteur. */
  Authors: 'auteurs',
} as const;
export type CaseChange = (typeof CaseChange)[keyof typeof CaseChange];
