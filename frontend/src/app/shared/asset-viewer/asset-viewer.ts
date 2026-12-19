import { HttpClient } from '@angular/common/http';
import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { AssetView } from '@enquetes/shared';

/** Affiche une pièce du dossier : image, vidéo ou texte (lu depuis le stockage). */
@Component({
  selector: 'app-asset-viewer',
  template: `
    @let a = asset();
    <figure class="asset">
      @switch (a.kind) {
        @case ('image') {
          <a [href]="a.url" target="_blank" rel="noopener">
            <img [src]="a.url" [alt]="a.title" loading="lazy" />
          </a>
        }
        @case ('video') {
          <video [src]="a.url" controls preload="metadata"></video>
        }
        @case ('text') {
          @if (text.hasValue()) {
            <pre class="asset__text">{{ text.value() }}</pre>
          } @else if (text.error()) {
            <p class="alert alert--error">Document illisible.</p>
          } @else {
            <p class="muted">Chargement du document…</p>
          }
        }
      }
      <figcaption>{{ a.title }}</figcaption>
    </figure>
  `,
})
export class AssetViewer {
  private readonly http = inject(HttpClient);

  readonly asset = input.required<AssetView>();

  /** Texte affiché tel quel (jamais interprété en HTML). */
  protected readonly text = rxResource({
    params: () => this.asset(),
    stream: ({ params: a }) =>
      a.kind === 'text' && a.url ? this.http.get(a.url, { responseType: 'text' }) : of(''),
  });
}
