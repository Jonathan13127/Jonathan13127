import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { errorMessage } from '../../../core/api/error-message';
import { StudioService } from '../../../core/api/studio.service';
import { AuthService } from '../../../core/auth/auth.service';
import {
  ALLOWED_MIME_TYPES,
  AssetView,
  CaseInput,
  PlayerSummary,
  CaseStatus,
  Role,
  StudioCaseDetail,
} from '@enquetes/shared';
import { AssetViewer } from '../../../shared/asset-viewer/asset-viewer';
import { CaseFields } from '../case-fields';
import { createCaseForm } from '../case-form';

/** Bouton d'un changement de statut proposé à l'utilisateur. */
interface StatusAction {
  to: CaseStatus;
  label: string;
  primary?: boolean;
  /** Message de confirmation avant l'envoi. */
  confirm?: string;
  /** Demande un motif, conservé dans l'historique. */
  askComment?: boolean;
}

/** Libellé de chaque transition, selon le statut de départ et d'arrivée. */
function statusAction(from: CaseStatus, to: CaseStatus, role: Role | null): StatusAction {
  switch (`${from}>${to}`) {
    case 'EnEcriture>EnRelecture':
      return { to, label: 'Soumettre à relecture', primary: true };
    case 'EnRelecture>EnEcriture':
      // Le scénariste retire sa propre demande ; un relecteur la refuse avec un motif.
      return role === Role.Scenarist
        ? {
            to,
            label: 'Annuler la demande de relecture',
            confirm: 'Annuler la demande de relecture et repasser le dossier en écriture ?',
          }
        : { to, label: 'Renvoyer en écriture', askComment: true };
    case 'EnRelecture>Inactive':
      return { to, label: 'Approuver', primary: true };
    case 'Inactive>Active':
      return { to, label: 'Publier', primary: true };
    case 'Active>Inactive':
      return { to, label: 'Retirer du catalogue' };
    case 'Inactive>EnEcriture':
      return {
        to,
        label: 'Rouvrir en écriture',
        confirm: 'Rouvrir le dossier ? Les parties encore ouvertes seront abandonnées.',
      };
    default:
      return { to, label: to };
  }
}

/** Navigateurs qui ne donnent pas de type MIME aux fichiers Markdown. */
const EXTENSION_TYPES: Record<string, string> = { md: 'text/markdown', markdown: 'text/markdown' };

@Component({
  selector: 'app-case-editor',
  imports: [RouterLink, ReactiveFormsModule, CaseFields, AssetViewer],
  templateUrl: './case-editor.html',
})
export class CaseEditor implements OnInit {
  private readonly studio = inject(StudioService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthService);

  /** Paramètre de route `:id`. */
  readonly id = input.required<string>();

  protected readonly detail = signal<StudioCaseDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly caseForm = createCaseForm();

  /** Auteur du dossier et dossier en écriture : le contenu est modifiable. */
  protected readonly editable = computed(() => {
    const d = this.detail();
    return !!d?.canEdit && d.status === 'EnEcriture';
  });
  protected readonly myId = computed(() => this.auth.user()?.id ?? null);
  protected readonly authorEmail = signal('');

  /** Changements de statut permis à l'utilisateur (calculés par le serveur). */
  protected readonly statusActions = computed(() => {
    const d = this.detail();
    if (!d) return [];
    return (d.allowedTransitions ?? []).map((to) => statusAction(d.status, to, this.auth.role()));
  });

  /** L'énigme : texte du dossier et question unique posée aux joueurs. */
  protected readonly puzzleForm = this.fb.group({
    briefing: ['', Validators.maxLength(20000)],
    question: ['', Validators.maxLength(500)],
    answers: [''],
    hint: ['', Validators.maxLength(1000)],
  });

  protected readonly acceptedTypes = Object.keys(ALLOWED_MIME_TYPES).join(',') + ',.md';
  protected readonly typeHelp = Object.values(ALLOWED_MIME_TYPES)
    .map((t) => `${t.label} (${formatSize(t.maxSize)})`)
    .join(', ');
  protected readonly uploadTitle = signal('');
  protected readonly uploadProgress = signal<number | null>(null);

  ngOnInit(): void {
    this.load();
  }

  // ---------- Informations générales ----------

  saveInfo(): void {
    if (this.caseForm.invalid) {
      this.caseForm.markAllAsTouched();
      return;
    }
    this.call(this.studio.update(this.id(), this.caseForm.getRawValue()), (d) => {
      this.setDetail(d);
      this.notice.set('Informations enregistrées.');
    });
  }

  changeStatus(action: StatusAction): void {
    if (action.confirm && !confirm(action.confirm)) return;
    let comment: string | undefined;
    if (action.askComment) {
      const answer = prompt('Motif (facultatif), conservé dans l’historique :');
      if (answer === null) return;
      comment = answer.trim() || undefined;
    }
    this.call(this.studio.changeStatus(this.id(), action.to, comment), (d) => {
      this.setDetail(d);
      this.notice.set(`Dossier « ${d.statusLabel} ».`);
    });
  }

  // ---------- Auteurs ----------

  addAuthor(): void {
    const email = this.authorEmail().trim();
    if (!email) return;
    this.call(this.studio.addAuthor(this.id(), email), (d) => {
      this.setDetail(d);
      this.authorEmail.set('');
      this.notice.set('Auteur ajouté.');
    });
  }

  removeAuthor(author: PlayerSummary): void {
    const self = author.id === this.myId();
    const question = self
      ? 'Vous retirer des auteurs ? Vous ne pourrez plus modifier ce dossier.'
      : `Retirer ${author.displayName} des auteurs ?`;
    if (!confirm(question)) return;
    this.call(this.studio.removeAuthor(this.id(), author.id), () => {
      // Un scénariste qui se retire perd l'accès au dossier.
      if (self && this.auth.role() !== 'admin') {
        void this.router.navigateByUrl('/studio');
      } else {
        this.load();
        this.notice.set('Auteur retiré.');
      }
    });
  }

  deleteCase(): void {
    if (!confirm('Supprimer définitivement cette enquête et tous ses médias ?')) return;
    this.call(this.studio.remove(this.id()), () => void this.router.navigateByUrl('/studio'));
  }

  // ---------- Énigme ----------

  savePuzzle(): void {
    if (this.puzzleForm.invalid) {
      this.puzzleForm.markAllAsTouched();
      return;
    }
    const v = this.puzzleForm.getRawValue();
    const input: Partial<CaseInput> = {
      briefing: v.briefing,
      question: v.question.trim(),
      acceptedAnswers: v.answers
        .split('\n')
        .map((a) => a.trim())
        .filter(Boolean),
      hint: v.hint.trim() || null,
    };
    this.call(this.studio.update(this.id(), input), (d) => {
      this.setDetail(d);
      this.notice.set('Énigme enregistrée.');
    });
  }

  // ---------- Médias ----------

  upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const type = file.type || EXTENSION_TYPES[ext] || '';
    const rule = ALLOWED_MIME_TYPES[type];
    if (!rule) {
      this.error.set(`Type de fichier non accepté. Formats : ${this.typeHelp}.`);
      return;
    }
    if (file.size > rule.maxSize) {
      this.error.set(
        `Fichier trop volumineux (max ${formatSize(rule.maxSize)} pour ${rule.label}).`,
      );
      return;
    }
    const typed = file.type ? file : new File([file], file.name, { type });
    this.error.set(null);
    this.uploadProgress.set(0);
    this.studio.upload(this.id(), typed, this.uploadTitle()).subscribe({
      next: (e) => {
        if ('progress' in e) this.uploadProgress.set(e.progress);
        else this.addAsset(e.asset);
      },
      error: (err: unknown) => {
        this.uploadProgress.set(null);
        this.error.set(errorMessage(err));
        this.load();
      },
      complete: () => {
        this.uploadProgress.set(null);
        this.uploadTitle.set('');
        input.value = '';
      },
    });
  }

  deleteAsset(asset: AssetView): void {
    if (!confirm(`Supprimer « ${asset.title} » ?`)) return;
    this.call(this.studio.removeAsset(asset.id), () => this.load());
  }

  // ---------- Utilitaires ----------

  private load(): void {
    this.studio.get(this.id()).subscribe({
      next: (d) => this.setDetail(d),
      error: (err: unknown) => this.error.set(errorMessage(err)),
    });
  }

  private setDetail(d: StudioCaseDetail): void {
    this.detail.set(d);
    const editable = !!d.canEdit && d.status === 'EnEcriture';
    for (const form of [this.caseForm, this.puzzleForm]) {
      if (editable) form.enable();
      else form.disable();
    }
    this.caseForm.reset({
      title: d.title,
      summary: d.summary,
      difficulty: d.difficulty,
      minPlayers: d.minPlayers,
      maxPlayers: d.maxPlayers,
      estimatedMinutes: d.estimatedMinutes,
      isPremium: d.isPremium,
    });
    this.puzzleForm.reset({
      briefing: d.briefing,
      question: d.question,
      answers: d.acceptedAnswers.join('\n'),
      hint: d.hint ?? '',
    });
  }

  private addAsset(asset: AssetView): void {
    this.detail.update((d) => (d ? { ...d, assets: [...d.assets, asset] } : d));
  }

  private call<T>(request: Observable<T>, onSuccess: (value: T) => void): void {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    request.subscribe({
      next: (value) => {
        this.saving.set(false);
        onSuccess(value);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(errorMessage(err));
      },
    });
  }
}

/** Taille lisible : « 20 Mo », « 1 Go ». */
function formatSize(bytes: number): string {
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${mb / 1024} Go` : `${mb} Mo`;
}
