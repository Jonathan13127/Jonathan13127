import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModule } from './admin/admin.module.js';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { CasesModule } from './cases/cases.module.js';
import { GameEventsModule } from './games/game-events.module.js';
import { GamesModule } from './games/games.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { StorageModule } from './storage/storage.module.js';
import { StudioModule } from './studio/studio.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const database = config.get<string>(
          'DATABASE_PATH',
          'data/enquetes.sqlite',
        );
        if (database !== ':memory:') {
          mkdirSync(dirname(database), { recursive: true });
        }
        return {
          type: 'better-sqlite3' as const,
          database,
          autoLoadEntities: true,
          // Pratique en développement ; à remplacer par des migrations en production.
          synchronize: config.get<string>('NODE_ENV') !== 'production',
        };
      },
    }),
    // Limite globale : 100 requêtes/min par IP ; plus stricte sur l'auth (voir AuthController).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    AuditModule,
    SettingsModule,
    GameEventsModule,
    StorageModule,
    UsersModule,
    AuthModule,
    CasesModule,
    GamesModule,
    StudioModule,
    AdminModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Toutes les routes exigent un JWT, sauf celles marquées @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
