import { Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { DIFFICULTIES, MAX_PLAYERS } from '../../core/models';
import { CaseForm } from './case-form';

/** Champs du formulaire d'enquête, partagés entre création et édition. */
@Component({
  selector: 'app-case-fields',
  imports: [ReactiveFormsModule],
  template: `
    <div [formGroup]="form()" class="form-grid">
      <label class="field field--wide">
        <span>Titre</span>
        <input formControlName="title" />
      </label>
      <label class="field field--wide">
        <span>Résumé (visible dans le catalogue)</span>
        <textarea formControlName="summary" rows="3"></textarea>
      </label>
      <label class="field">
        <span>Difficulté</span>
        <select formControlName="difficulty">
          @for (d of difficulties; track d) {
            <option [value]="d">{{ d }}</option>
          }
        </select>
      </label>
      <label class="field">
        <span>Durée estimée (min)</span>
        <input type="number" formControlName="estimatedMinutes" min="5" max="600" />
      </label>
      <label class="field">
        <span>Joueurs min.</span>
        <input type="number" formControlName="minPlayers" min="1" [max]="maxPlayers" />
      </label>
      <label class="field">
        <span>Joueurs max. ({{ maxPlayers }} au plus)</span>
        <input type="number" formControlName="maxPlayers" min="1" [max]="maxPlayers" />
      </label>
      <label class="checkbox field--wide">
        <input type="checkbox" formControlName="isPremium" />
        Réservée aux comptes premium
      </label>
    </div>
  `,
})
export class CaseFields {
  readonly form = input.required<CaseForm>();
  protected readonly difficulties = DIFFICULTIES;
  protected readonly maxPlayers = MAX_PLAYERS;
}
