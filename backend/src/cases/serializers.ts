import {
  type AssetView,
  canAccessPremium,
  type AppSettings,
  type CaseSummary,
  isCoopAvailable,
  Role,
} from '@enquetes/shared';
import { CaseAsset } from './case-asset.entity.js';
import { CaseFile } from './case.entity.js';

/** Fiche d'enquête visible dans le catalogue. */
export function toCaseSummary(
  c: CaseFile,
  role: Role,
  settings: AppSettings,
): CaseSummary {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    summary: c.summary,
    difficulty: c.difficulty,
    minPlayers: c.minPlayers,
    maxPlayers: c.maxPlayers,
    estimatedMinutes: c.estimatedMinutes,
    isPremium: c.isPremium,
    /** Premium mais l'utilisateur n'y a pas accès. */
    locked: c.isPremium && !canAccessPremium(role),
    coopEnabled: c.coopEnabled,
    coopAvailable: isCoopAvailable(settings, c),
  };
}

/** Une enquête se joue dès qu'elle a une question et au moins une réponse. */
export function hasQuestion(c: CaseFile): boolean {
  return c.question.trim().length > 0 && c.acceptedAnswers.length > 0;
}

export function toAssetView(asset: CaseAsset, url: string | null): AssetView {
  return {
    id: asset.id,
    kind: asset.kind,
    mimeType: asset.mimeType,
    size: asset.size,
    title: asset.title,
    originalName: asset.originalName,
    status: asset.status,
    url,
  };
}
