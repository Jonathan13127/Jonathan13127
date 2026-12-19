import {
  type AssetView,
  canAccessPremium,
  type AppSettings,
  type CaseSummary,
  isCoopAvailable,
  type PlayerStep,
  Role,
  type StudioStep,
} from '@enquetes/shared';
import { CaseAsset } from './case-asset.entity.js';
import { CaseStep } from './case-step.entity.js';
import { CaseFile } from './case.entity.js';

/** Fiche d'enquête visible dans le catalogue. */
export function toCaseSummary(
  c: CaseFile & { stepCount?: number },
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
    stepCount: c.stepCount ?? c.steps?.length ?? 0,
    /** Premium mais l'utilisateur n'y a pas accès. */
    locked: c.isPremium && !canAccessPremium(role),
    coopEnabled: c.coopEnabled,
    coopAvailable: isCoopAvailable(settings, c),
  };
}

/** Étape côté joueur : sans les réponses. */
export function toPlayerStep(step: CaseStep): PlayerStep {
  return {
    id: step.id,
    position: step.position,
    title: step.title,
    briefing: step.briefing,
    question: step.question,
    hasHint: !!step.hint,
  };
}

/** Étape côté studio : complète. */
export function toStudioStep(step: CaseStep): StudioStep {
  return {
    ...toPlayerStep(step),
    acceptedAnswers: step.acceptedAnswers,
    hint: step.hint,
  };
}

export function toAssetView(asset: CaseAsset, url: string | null): AssetView {
  return {
    id: asset.id,
    stepId: asset.stepId,
    kind: asset.kind,
    mimeType: asset.mimeType,
    size: asset.size,
    title: asset.title,
    originalName: asset.originalName,
    status: asset.status,
    url,
  };
}
