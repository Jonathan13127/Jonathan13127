import {
  IsIn,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ALLOWED_MIME_TYPES,
  type UpdateAssetInput,
  type UploadRequestInput,
} from '@enquetes/shared';

export class RequestUploadDto implements UploadRequestInput {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  fileName: string;

  @IsIn(Object.keys(ALLOWED_MIME_TYPES), {
    message:
      'Type de fichier non accepté (PNG, JPEG, WebP, MP4, WebM, TXT, MD)',
  })
  mimeType: string;

  @IsInt()
  @IsPositive()
  size: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}

export class UpdateAssetDto implements UpdateAssetInput {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  title?: string;
}
