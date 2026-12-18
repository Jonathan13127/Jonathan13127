import { Module } from '@nestjs/common';
import { FavoritesModule } from './favorites/favorites.module.js';
import { GeoModule } from './geo/geo.module.js';

@Module({
  imports: [GeoModule, FavoritesModule],
})
export class AppModule {}
