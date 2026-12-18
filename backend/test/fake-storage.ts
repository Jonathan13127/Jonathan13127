import type { ObjectInfo } from '../src/storage/storage.service.js';

/** Stockage S3 simulé en mémoire pour les tests. */
export class FakeStorage {
  readonly objects = new Map<string, ObjectInfo>();

  onModuleInit() {}

  presignUpload(key: string) {
    return Promise.resolve(`https://s3.test/put/${key}`);
  }

  presignDownload(key: string) {
    return Promise.resolve(`https://s3.test/get/${key}`);
  }

  /** Simule l'envoi du fichier par le navigateur. */
  put(key: string, info: ObjectInfo) {
    this.objects.set(key, info);
  }

  head(key: string) {
    return Promise.resolve(this.objects.get(key) ?? null);
  }

  delete(key: string) {
    this.objects.delete(key);
    return Promise.resolve();
  }

  deletePrefix(prefix: string) {
    for (const key of this.objects.keys()) {
      if (key.startsWith(prefix)) this.objects.delete(key);
    }
    return Promise.resolve();
  }
}
