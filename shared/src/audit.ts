/** Événements journalisés. La valeur est stockée en base : ne pas la renommer. */
export const AuditEvent = {
  CaseCreated: 'dossier.creation',
  CaseUpdated: 'dossier.mise_a_jour',
  CaseStatusChanged: 'dossier.changement_statut',
  CaseDeleted: 'dossier.suppression',
  AccountCreated: 'compte.creation',
  RoleChanged: 'compte.changement_role',
  AccountDeleted: 'compte.suppression',
} as const;
export type AuditEvent = (typeof AuditEvent)[keyof typeof AuditEvent];

/** Nature de l'objet concerné par un événement. */
export const AuditTargetType = {
  Case: 'dossier',
  Account: 'compte',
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
};

export function targetTypeOf(event: AuditEvent): AuditTargetType {
  return event.startsWith('dossier.')
    ? AuditTargetType.Case
    : AuditTargetType.Account;
}

/**
 * Détail d'une mise à jour de dossier (champ `details.action`), pour savoir
 * ce qui a changé : texte de l'enquête, étape, média…
 */
export const CaseChange = {
  Info: 'infos',
  StepAdded: 'etape.ajout',
  StepUpdated: 'etape.modification',
  StepRemoved: 'etape.suppression',
  StepsReordered: 'etapes.ordre',
  AssetAdded: 'media.ajout',
  AssetUpdated: 'media.modification',
  AssetRemoved: 'media.suppression',
} as const;
export type CaseChange = (typeof CaseChange)[keyof typeof CaseChange];
