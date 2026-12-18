import { inject } from '@angular/core';
import { NonNullableFormBuilder, Validators } from '@angular/forms';
import { CaseInput, MAX_PLAYERS } from '../../core/models';

/** Formulaire des informations générales d'une enquête (création et édition). */
export function createCaseForm(initial?: Partial<CaseInput>) {
  return inject(NonNullableFormBuilder).group({
    title: [
      initial?.title ?? '',
      [Validators.required, Validators.minLength(3), Validators.maxLength(120)],
    ],
    summary: [initial?.summary ?? '', Validators.maxLength(2000)],
    difficulty: [initial?.difficulty ?? ('facile' as CaseInput['difficulty']), Validators.required],
    minPlayers: [
      initial?.minPlayers ?? 1,
      [Validators.required, Validators.min(1), Validators.max(MAX_PLAYERS)],
    ],
    maxPlayers: [
      initial?.maxPlayers ?? MAX_PLAYERS,
      [Validators.required, Validators.min(1), Validators.max(MAX_PLAYERS)],
    ],
    estimatedMinutes: [
      initial?.estimatedMinutes ?? 30,
      [Validators.required, Validators.min(5), Validators.max(600)],
    ],
    isPremium: [initial?.isPremium ?? false],
  });
}

export type CaseForm = ReturnType<typeof createCaseForm>;
