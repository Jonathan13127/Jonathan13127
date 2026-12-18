import { Injectable, NotFoundException, OnModuleDestroy } from '@nestjs/common';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { CreateFavorite, Favorite } from './favorites.schemas.js';

/** Favorites ("blips") stored in SQLite through Node's built-in driver. */
@Injectable()
export class FavoritesService implements OnModuleDestroy {
  private readonly db: DatabaseSync;

  constructor() {
    const path = process.env.DB_PATH ?? 'data/waypoint.db';
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS favorites (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        name       TEXT    NOT NULL,
        label      TEXT    NOT NULL DEFAULT '',
        lon        REAL    NOT NULL,
        lat        REAL    NOT NULL,
        created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )`);
  }

  list(): Favorite[] {
    return this.db
      .prepare('SELECT id, name, label, lon, lat, created_at AS createdAt FROM favorites ORDER BY id DESC')
      .all() as unknown as Favorite[];
  }

  create(input: CreateFavorite): Favorite {
    return this.db
      .prepare(
        `INSERT INTO favorites (name, label, lon, lat) VALUES (?, ?, ?, ?)
         RETURNING id, name, label, lon, lat, created_at AS createdAt`,
      )
      .get(input.name, input.label, input.lon, input.lat) as unknown as Favorite;
  }

  remove(id: number): void {
    const { changes } = this.db.prepare('DELETE FROM favorites WHERE id = ?').run(id);
    if (changes === 0) throw new NotFoundException(`Favori ${id} introuvable`);
  }

  onModuleDestroy() {
    this.db.close();
  }
}
