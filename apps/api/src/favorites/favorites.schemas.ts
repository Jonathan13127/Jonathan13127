import { z } from 'zod';

export const createFavoriteSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  label: z.string().trim().max(200).default(''),
  lon: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
});
export type CreateFavorite = z.infer<typeof createFavoriteSchema>;

export const favoriteIdSchema = z.coerce.number().int().positive();

export interface Favorite extends CreateFavorite {
  id: number;
  createdAt: string;
}
