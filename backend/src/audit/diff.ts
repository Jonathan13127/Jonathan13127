export type FieldChanges = Record<string, { from: unknown; to: unknown }>;

/**
 * Champs de `patch` dont la valeur diffère de `current`, avec l'ancienne et
 * la nouvelle valeur. Les champs absents (undefined) du patch sont ignorés.
 */
export function diffFields<T extends object>(
  current: T,
  patch: Partial<T>,
): FieldChanges {
  const changes: FieldChanges = {};
  for (const key of Object.keys(patch) as (keyof T & string)[]) {
    const to = patch[key];
    const from = current[key];
    if (to !== undefined && JSON.stringify(from) !== JSON.stringify(to)) {
      changes[key] = { from, to };
    }
  }
  return changes;
}
