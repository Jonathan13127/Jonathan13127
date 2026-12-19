export const AssetKind = {
  Image: 'image',
  Video: 'video',
  Text: 'text',
} as const;
export type AssetKind = (typeof AssetKind)[keyof typeof AssetKind];

/** Un média est « pending » entre la demande d'envoi et sa confirmation. */
export const AssetStatus = {
  Pending: 'pending',
  Ready: 'ready',
} as const;
export type AssetStatus = (typeof AssetStatus)[keyof typeof AssetStatus];

export interface MimeTypeRule {
  kind: AssetKind;
  /** Libellé affiché (ex. « PNG »). */
  label: string;
  /** Taille maximale en octets. */
  maxSize: number;
  /** Extension du fichier dans le stockage. */
  extension: string;
}

const MB = 1024 * 1024;

/** Types de fichiers acceptés et taille maximale par type. */
export const ALLOWED_MIME_TYPES: Readonly<Record<string, MimeTypeRule>> = {
  'image/png': {
    kind: AssetKind.Image,
    label: 'PNG',
    maxSize: 20 * MB,
    extension: '.png',
  },
  'image/jpeg': {
    kind: AssetKind.Image,
    label: 'JPEG',
    maxSize: 20 * MB,
    extension: '.jpg',
  },
  'image/webp': {
    kind: AssetKind.Image,
    label: 'WebP',
    maxSize: 20 * MB,
    extension: '.webp',
  },
  'video/mp4': {
    kind: AssetKind.Video,
    label: 'MP4',
    maxSize: 1024 * MB,
    extension: '.mp4',
  },
  'video/webm': {
    kind: AssetKind.Video,
    label: 'WebM',
    maxSize: 1024 * MB,
    extension: '.webm',
  },
  'text/plain': {
    kind: AssetKind.Text,
    label: 'TXT',
    maxSize: 2 * MB,
    extension: '.txt',
  },
  'text/markdown': {
    kind: AssetKind.Text,
    label: 'Markdown',
    maxSize: 2 * MB,
    extension: '.md',
  },
};
