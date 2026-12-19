import { Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AdminService } from '../../core/api/admin.service';
import { errorMessage } from '../../core/api/error-message';
import { StudioService } from '../../core/api/studio.service';
import { AuthService } from '../../core/auth/auth.service';
import { Role, ROLE_LABELS, ROLES, StudioCase, PublicUser } from '@enquetes/shared';

@Component({
  selector: 'app-admin',
  imports: [RouterLink],
  templateUrl: './admin.html',
})
export class Admin {
  private readonly adminApi = inject(AdminService);
  private readonly studioApi = inject(StudioService);
  protected readonly auth = inject(AuthService);

  protected readonly tab = signal<'users' | 'cases'>('users');
  protected readonly roles = ROLES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly search = signal('');
  protected readonly error = signal<string | null>(null);

  protected readonly users = rxResource({
    params: () => this.search(),
    stream: ({ params }) => this.adminApi.users(params),
  });
  protected readonly cases = rxResource({ stream: () => this.studioApi.list() });

  /** Change d'onglet et recharge ses données (elles ont pu changer ailleurs). */
  showTab(tab: 'users' | 'cases'): void {
    this.tab.set(tab);
    (tab === 'users' ? this.users : this.cases).reload();
  }

  setRole(user: PublicUser, role: Role): void {
    this.error.set(null);
    this.adminApi.setRole(user.id, role).subscribe({
      next: (updated) =>
        this.users.update((list) => list?.map((u) => (u.id === updated.id ? updated : u))),
      error: (err: unknown) => {
        this.error.set(errorMessage(err));
        this.users.reload();
      },
    });
  }

  /** Publie ou retire une enquête déjà relue (statut actif ↔ inactif). */
  toggleCase(c: StudioCase): void {
    this.error.set(null);
    this.studioApi.changeStatus(c.id, c.status === 'Active' ? 'Inactive' : 'Active').subscribe({
      next: ({ status, statusLabel }) =>
        this.cases.update((list) =>
          list?.map((x) => (x.id === c.id ? { ...x, status, statusLabel } : x)),
        ),
      error: (err: unknown) => this.error.set(errorMessage(err)),
    });
  }
}
