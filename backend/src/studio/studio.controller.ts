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
import { AddAuthorDto } from './dto/author.dto.js';
import { CreateCaseDto, UpdateCaseDto } from './dto/case.dto.js';
import { ChangeStatusDto } from './dto/status.dto.js';
import { StudioService } from './studio.service.js';

/**
 * Back-office des dossiers. Écriture : scénaristes, éditeurs et admins, et
 * seulement sur les dossiers dont ils sont auteurs (admins : tous).
 * Lecture et changement de statut : aussi les relecteurs (voir CASE_TRANSITIONS).
 */
@Controller('studio')
@Roles(Role.Scenarist, Role.Editor, Role.Admin)
export class StudioController {
  constructor(private readonly studio: StudioService) {}

  @Get('cases')
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  list(@CurrentUser() user: AuthUser) {
    return this.studio.list(user);
  }

  @Post('cases')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateCaseDto) {
    return this.studio.create(dto, user);
  }

  @Get('cases/:id')
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.get(id, user);
  }

  @Post('cases/:id/status')
  @HttpCode(200)
  @Roles(Role.Scenarist, Role.Reviewer, Role.Editor, Role.Admin)
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeStatusDto,
  ) {
    return this.studio.changeStatus(id, dto.status, user, dto.comment);
  }

  @Patch('cases/:id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCaseDto,
  ) {
    return this.studio.update(id, dto, user);
  }

  @Delete('cases/:id')
  @HttpCode(204)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.studio.remove(id, user);
  }

  @Post('cases/:id/authors')
  @HttpCode(200)
  addAuthor(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddAuthorDto,
  ) {
    return this.studio.addAuthor(id, dto.email, user);
  }

  @Delete('cases/:id/authors/:userId')
  @HttpCode(204)
  removeAuthor(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.studio.removeAuthor(id, userId, user);
  }

  @Post('cases/:id/assets')
  requestUpload(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RequestUploadDto,
  ) {
    return this.studio.requestUpload(id, dto, user);
  }

  @Post('assets/:assetId/confirm')
  @HttpCode(200)
  confirm(
    @CurrentUser() user: AuthUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.studio.confirmAsset(assetId, user);
  }

  @Patch('assets/:assetId')
  updateAsset(
    @CurrentUser() user: AuthUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Body() dto: UpdateAssetDto,
  ) {
    return this.studio.updateAsset(assetId, dto, user);
  }

  @Delete('assets/:assetId')
  @HttpCode(204)
  removeAsset(
    @CurrentUser() user: AuthUser,
    @Param('assetId', ParseUUIDPipe) assetId: string,
  ) {
    return this.studio.removeAsset(assetId, user);
  }
}
