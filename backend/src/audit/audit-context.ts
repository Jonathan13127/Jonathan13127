import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@enquetes/shared';

/** Personne à l'origine d'une action journalisée. */
export interface AuditActor {
  /** null : action du système (tâche de démarrage, script…). */
  id: string | null;
  name: string;
  email: string | null;
  role: Role | null;
}

export const SYSTEM_ACTOR: AuditActor = {
  id: null,
  name: 'Système',
  email: null,
  role: null,
};

interface AuditContextStore {
  actor?: AuditActor;
}

const storage = new AsyncLocalStorage<AuditContextStore>();

/**
 * Exécute `fn` avec `actor` comme auteur courant. Tout ce qui est journalisé
 * pendant `fn` (même en asynchrone) lui est attribué. Posé pour chaque requête
 * HTTP par AuditContextInterceptor ; à appeler soi-même hors requête.
 */
export function runAs<T>(actor: AuditActor, fn: () => T): T {
  return storage.run({ actor }, fn);
}

export function currentActor(): AuditActor | undefined {
  return storage.getStore()?.actor;
}
