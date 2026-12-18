export enum AssetKind {
  Image = 'image',
  Video = 'video',
  Text = 'text',
}

const MB = 1024 * 1024;

/** Types de fichiers acceptés et taille maximale par type. */
export const ALLOWED_MIME_TYPES: Record<
  string,
  { kind: AssetKind; maxSize: number; extension: string }
> = {
  'image/png': { kind: AssetKind.Image, maxSize: 20 * MB, extension: '.png' },
  'image/jpeg': { kind: AssetKind.Image, maxSize: 20 * MB, extension: '.jpg' },
  'image/webp': { kind: AssetKind.Image, maxSize: 20 * MB, extension: '.webp' },
  'video/mp4': { kind: AssetKind.Video, maxSize: 1024 * MB, extension: '.mp4' },
  'video/webm': {
    kind: AssetKind.Video,
    maxSize: 1024 * MB,
    extension: '.webm',
  },
  'text/plain': { kind: AssetKind.Text, maxSize: 2 * MB, extension: '.txt' },
  'text/markdown': { kind: AssetKind.Text, maxSize: 2 * MB, extension: '.md' },
};
