import { Body, Controller, Get, Patch } from '@nestjs/common';
import { Role } from '@enquetes/shared';
import { Roles } from '../auth/roles.decorator.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { SettingsService } from './settings.service.js';

@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Lisible par tout utilisateur connecté (l'interface s'y adapte). */
  @Get('settings')
  get() {
    return this.settings.get();
  }

  @Patch('admin/settings')
  @Roles(Role.Admin)
  update(@Body() dto: UpdateSettingsDto) {
    return this.settings.update(dto);
  }
}
