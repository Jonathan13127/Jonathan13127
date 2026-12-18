import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { FavoritesService } from './favorites.service.js';
import { createFavoriteSchema, favoriteIdSchema, type CreateFavorite } from './favorites.schemas.js';

@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  list() {
    return this.favorites.list();
  }

  @Post()
  create(@Body({ schema: createFavoriteSchema }) body: CreateFavorite) {
    return this.favorites.create(body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', { schema: favoriteIdSchema }) id: number) {
    this.favorites.remove(id);
  }
}
