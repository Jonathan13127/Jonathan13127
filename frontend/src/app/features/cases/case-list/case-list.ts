import { Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { CasesService } from '../../../core/api/cases.service';
import { CaseSummary, Difficulty, DIFFICULTIES } from '../../../core/models';

@Component({
  selector: 'app-case-list',
  imports: [RouterLink],
  templateUrl: './case-list.html',
})
export class CaseList {
  private readonly casesApi = inject(CasesService);

  protected readonly difficulties = DIFFICULTIES;
  protected readonly filter = signal<Difficulty | undefined>(undefined);
  protected readonly failed = signal(false);

  protected readonly cases = toSignal(
    toObservable(this.filter).pipe(
      switchMap((difficulty) =>
        this.casesApi.list(difficulty).pipe(
          catchError(() => {
            this.failed.set(true);
            return of([] as CaseSummary[]);
          }),
        ),
      ),
    ),
  );
}
