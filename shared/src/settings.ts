/**
 * Paramètres globaux de l'application (échelle « macro »), modifiables par un
 * admin. Les réglages par enquête (échelle « micro ») sont portés par le
 * dossier lui-même (ex. `coopEnabled`).
 */
export interface AppSettings {
  /** Interrupteur général du mode coop : éteint, aucune enquête n'est jouable en coop. */
  coopEnabled: boolean;
}

export type SettingKey = keyof AppSettings;

/** Valeurs appliquées tant qu'un admin ne les a pas modifiées. */
export const DEFAULT_SETTINGS: AppSettings = {
  coopEnabled: true,
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[];

export const SETTING_LABELS: Record<SettingKey, string> = {
  coopEnabled: 'Mode coop (toute l’application)',
};

/**
 * Le mode coop est-il proposé pour une enquête ? Il faut l'interrupteur
 * global, puis celui de l'enquête, et qu'elle se joue à plusieurs.
 */
export function isCoopAvailable(
  settings: Pick<AppSettings, 'coopEnabled'>,
  caseFile: { coopEnabled: boolean; maxPlayers: number },
): boolean {
  return (
    settings.coopEnabled && caseFile.coopEnabled && caseFile.maxPlayers >= 2
  );
}

/** Corps de PATCH /admin/settings : seules les clés fournies changent. */
export type UpdateSettingsInput = Partial<AppSettings>;
