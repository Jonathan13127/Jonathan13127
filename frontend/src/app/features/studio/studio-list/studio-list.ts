import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../../core/api/error-message';
import { StudioService } from '../../../core/api/studio.service';
import { CaseFields } from '../case-fields';
import { createCaseForm } from '../case-form';

@Component({
  selector: 'app-studio-list',
  imports: [RouterLink, ReactiveFormsModule, DatePipe, CaseFields],
  templateUrl: './studio-list.html',
})
export class StudioList {
  private readonly studio = inject(StudioService);
  private readonly router = inject(Router);

  protected readonly cases = rxResource({ stream: () => this.studio.list() });
  protected readonly showForm = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = createCaseForm();

  create(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.studio.create(this.form.getRawValue()).subscribe({
      next: (c) => void this.router.navigate(['/studio', c.id]),
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(errorMessage(err));
      },
    });
  }
}
