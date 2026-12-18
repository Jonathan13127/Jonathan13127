import { CaseFile, Difficulty } from './case.entity.js';

/** Enquêtes de démonstration insérées au démarrage si absentes. */
export const SEED_CASES: Omit<CaseFile, 'id'>[] = [
  {
    slug: 'le-vol-du-musee',
    title: 'Le vol du musée',
    summary:
      'Une toile de maître a disparu pendant la nuit. Aucune effraction, trois gardiens, une seule vérité.',
    difficulty: Difficulty.Easy,
    minPlayers: 1,
    maxPlayers: 2,
    estimatedMinutes: 20,
  },
  {
    slug: 'meurtre-au-manoir',
    title: 'Meurtre au manoir Delacroix',
    summary:
      'Le patriarche est retrouvé sans vie dans sa bibliothèque fermée à clé. Six héritiers, six mobiles.',
    difficulty: Difficulty.Medium,
    minPlayers: 1,
    maxPlayers: 4,
    estimatedMinutes: 45,
  },
  {
    slug: 'le-dernier-train',
    title: 'Le dernier train de nuit',
    summary:
      "Un passager disparaît entre deux gares. Le train ne s'est jamais arrêté.",
    difficulty: Difficulty.Hard,
    minPlayers: 1,
    maxPlayers: 4,
    estimatedMinutes: 60,
  },
  {
    slug: 'affaire-cendres',
    title: "L'affaire des Cendres",
    summary:
      "Une série d'incendies criminels, un seul indice commun : une carte postale vierge laissée sur place.",
    difficulty: Difficulty.Expert,
    minPlayers: 2,
    maxPlayers: 6,
    estimatedMinutes: 90,
  },
];
