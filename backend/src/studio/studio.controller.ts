import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { Roles } from '../auth/roles.decorator.js';
import { Role } from '@enquetes/shared';
import { RequestUploadDto, UpdateAssetDto } from './dto/asset.dto.js';
import { CreateCaseDto, UpdateCaseDto } from './dto/case.dto.js';
import { ChangeStatusDto } from './dto/status.dto.js';
import { StudioService } from './studio.service.js';

/**
 * Back-office des dossiers. Écriture : scénaristes, éditeurs et admins.
 * Lecture et changement de statut : aussi les relecteurs (voir CASE_TRANSITIONS).
 */
@Controller('studio')
@Roles(Role.Scenarist, Role.Editor, Role.Admin)
export class StudioController {
  constructor(private readonly studio: StudioService) {}

  @Get('cases')
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  list() {
    return this.studio.list();
  }

  @Post('cases')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCaseDto) {
    return this.studio.create(dto, user.role);
  }

  @Get('cases/:id')
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.get(id, user.role);
  }

  @Post('cases/:id/status')
  @HttpCode(200)
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ) {
    return this.studio.changeStatus(id, dto.status, user.role, dto.comment);
  }

  @Patch('cases/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCaseDto,
  ) {
    return this.studio.update(id, dto, user.role);
  }

  @Delete('cases/:id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.studio.remove(id);
  }

  @Post('cases/:id/assets')
  requestUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestUploadDto,
  ) {
    return this.studio.requestUpload(id, dto);
  }

  @Post('assets/:assetId/confirm')
  @HttpCode(200)
  confirm(@Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.studio.confirmAsset(assetId);
  }

  @Patch('assets/:assetId')
  updateAsset(
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.studio.updateAsset(assetId, dto);
  }

  @Delete('assets/:assetId')
  @HttpCode(204)
  removeAsset(@Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.studio.removeAsset(assetId);
  }
}
