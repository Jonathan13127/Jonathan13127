import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  type AppSettings,
  AuditEvent,
  DEFAULT_SETTINGS,
  SETTING_KEYS,
  SETTING_LABELS,
  type UpdateSettingsInput,
} from '@enquetes/shared';
import { AuditService } from '../audit/audit.service.js';
import { AppSetting } from './app-setting.entity.js';

/**
 * Paramètres globaux de l'application. Lus en base à chaque appel (pas de
 * cache) : un changement s'applique tout de suite, même avec plusieurs
 * instances de l'API.
 */
@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(AppSetting)
    private readonly settings: Repository<AppSetting>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<AppSettings> {
    const rows = await this.settings.find();
    const stored = new Map(rows.map((r) => [r.key, r.value]));
    const result = { ...DEFAULT_SETTINGS };
    for (const key of SETTING_KEYS) {
      if (stored.has(key)) {
        Object.assign(result, { [key]: stored.get(key) });
      }
    }
    return result;
  }

  /** Applique les clés fournies ; chaque changement effectif est journalisé. */
  async update(patch: UpdateSettingsInput): Promise<AppSettings> {
    const current = await this.get();
    await this.dataSource.transaction(async (em) => {
      for (const key of SETTING_KEYS) {
        const to = patch[key];
        if (to === undefined || to === current[key]) continue;
        await em.save(em.create(AppSetting, { key, value: to }));
        await this.audit.record(
          {
            event: AuditEvent.SettingChanged,
            targetId: key,
            targetLabel: SETTING_LABELS[key],
            details: { from: current[key], to },
          },
          em,
        );
      }
    });
    return this.get();
  }
}
