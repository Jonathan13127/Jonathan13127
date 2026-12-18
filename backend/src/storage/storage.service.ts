import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface ObjectInfo {
  size: number;
  contentType?: string;
}

/**
 * Accès au stockage objet via l'API S3. Compatible avec tout fournisseur S3 :
 * SeaweedFS ou Garage en local, Cloudflare R2, Scaleway, OVH, AWS S3 en production.
 *
 * Les fichiers ne transitent jamais par l'API : le navigateur envoie et lit
 * directement dans le bucket via des URL présignées à durée limitée.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly bucket: string;
  /** Client utilisé par l'API (endpoint interne, ex. http://seaweedfs:8333). */
  private readonly client: S3Client;
  /** Client utilisé pour signer les URL données au navigateur (endpoint public). */
  private readonly publicClient: S3Client;
  private readonly corsOrigins: string[];

  constructor(config: ConfigService) {
    this.bucket = config.get<string>('S3_BUCKET', 'enquetes');
    const endpoint = config.get<string>('S3_ENDPOINT');
    const publicEndpoint = config.get<string>(
      'S3_PUBLIC_ENDPOINT',
      endpoint ?? '',
    );
    const base = {
      region: config.get<string>('S3_REGION', 'us-east-1'),
      forcePathStyle:
        config.get<string>('S3_FORCE_PATH_STYLE', 'true') === 'true',
      // Sinon le SDK signe une somme de contrôle du corps (vide) dans les URL
      // présignées, et l'envoi réel par le navigateur est rejeté (BadDigest).
      requestChecksumCalculation: 'WHEN_REQUIRED' as const,
      responseChecksumValidation: 'WHEN_REQUIRED' as const,
      credentials: {
        accessKeyId: config.get<string>('S3_ACCESS_KEY', ''),
        secretAccessKey: config.get<string>('S3_SECRET_KEY', ''),
      },
    };
    this.client = new S3Client({ ...base, endpoint });
    this.publicClient = new S3Client({
      ...base,
      endpoint: publicEndpoint || undefined,
    });
    this.corsOrigins = [
      config.get<string>('FRONTEND_URL', 'http://localhost:4200'),
    ];
  }

  /** Crée le bucket et sa règle CORS si besoin. N'empêche pas le démarrage. */
  async onModuleInit() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(
          new CreateBucketCommand({ Bucket: this.bucket }),
        );
        this.logger.log(`Bucket "${this.bucket}" créé`);
      } catch (error) {
        this.logger.warn(
          `Stockage S3 indisponible (${(error as Error).message}) : les médias ne fonctionneront pas`,
        );
        return;
      }
    }
    try {
      await this.client.send(
        new PutBucketCorsCommand({
          Bucket: this.bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: this.corsOrigins,
                AllowedMethods: ['GET', 'PUT', 'HEAD'],
                AllowedHeaders: ['*'],
                ExposeHeaders: ['ETag'],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Règle CORS non appliquée : ${(error as Error).message}`,
      );
    }
  }

  /** URL d'envoi (PUT) valable `expiresIn` secondes, liée au type MIME. */
  presignUpload(
    key: string,
    contentType: string,
    expiresIn = 900,
  ): Promise<string> {
    return getSignedUrl(
      this.publicClient,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      }),
      { expiresIn },
    );
  }

  /** URL de lecture (GET) valable `expiresIn` secondes. */
  presignDownload(key: string, expiresIn = 3600): Promise<string> {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn },
    );
  }

  /** Métadonnées d'un objet, ou null s'il n'existe pas. */
  async head(key: string): Promise<ObjectInfo | null> {
    try {
      const res = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return { size: res.ContentLength ?? 0, contentType: res.ContentType };
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  /** Supprime tous les objets sous un préfixe (ex. tout le dossier d'une enquête). */
  async deletePrefix(prefix: string): Promise<void> {
    let token: string | undefined;
    do {
      const page = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: prefix,
          ContinuationToken: token,
        }),
      );
      const keys = (page.Contents ?? []).flatMap((o) =>
        o.Key ? [{ Key: o.Key }] : [],
      );
      if (keys.length > 0) {
        await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.bucket,
            Delete: { Objects: keys },
          }),
        );
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
  }
}
