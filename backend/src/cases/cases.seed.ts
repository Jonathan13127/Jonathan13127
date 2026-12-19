import { Difficulty } from '@enquetes/shared';

export interface SeedCase {
  slug: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  isPremium: boolean;
  briefing: string;
  question: string;
  acceptedAnswers: string[];
  hint?: string;
}

/**
 * Enquêtes de démonstration, insérées (et activées) au démarrage si absentes.
 * La première réponse acceptée est montrée aux joueurs une fois l'affaire résolue.
 */
export const SEED_CASES: SeedCase[] = [
  {
    slug: 'le-vol-du-musee',
    title: 'Le vol du musée',
    summary:
      'Une toile de maître a disparu pendant la nuit. Aucune effraction, trois gardiens, une seule vérité.',
    difficulty: Difficulty.Easy,
    minPlayers: 1,
    maxPlayers: 2,
    estimatedMinutes: 20,
    isPremium: false,
    briefing: [
      "La salle 4 est intacte, l'alarme n'a pas sonné.",
      'Registre des portes : une seule ouverture cette nuit, celle de la réserve, à 2 h 14.',
      'Planning des gardiens : Marc (ronde du hall, 1 h à 3 h), Inès (poste vidéo, toute la nuit), Paul (pause de 2 h à 2 h 30).',
      'Gestion des badges : seul Paul possède le badge de la réserve.',
    ].join('\n\n'),
    question: 'Quel gardien a volé la toile ?',
    acceptedAnswers: ['Paul'],
    hint: 'Croisez le registre des portes avec les badges.',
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
    isPremium: false,
    briefing: [
      "La bibliothèque était fermée de l'intérieur. La fenêtre est entrouverte, un lierre épais grimpe le long du mur.",
      'Rapport du légiste : trace de poison sur les lèvres. Sur le bureau, une tasse de thé froide et un coupe-papier propre.',
      'Témoignage du majordome : « Seule Hélène, la gouvernante, a monté le thé ce soir-là. »',
      "Note de l'inspecteur : Hélène est la seule de la maison à jardiner. Ses gants sont couverts de feuilles de lierre.",
    ].join('\n\n'),
    question: 'Qui a tué le patriarche ?',
    acceptedAnswers: ['Hélène', 'la gouvernante', 'Hélène la gouvernante'],
    hint: 'Comment le meurtrier est-il sorti, et qui a apporté la tasse ?',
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
    isPremium: true,
    briefing: [
      'Le contrôleur a poinçonné le billet de M. Varga, wagon 7, à 23 h 10.',
      'À 23 h 40, sa couchette était vide, sa valise toujours là.',
      'Entre 23 h 10 et 23 h 40, le train a ralenti une seule fois, à 23 h 25, sur le viaduc de la Combe.',
    ].join('\n\n'),
    question: 'Où M. Varga a-t-il quitté le train ?',
    acceptedAnswers: [
      'le viaduc de la Combe',
      'viaduc de la combe',
      'le viaduc',
      'viaduc',
      'sur le viaduc',
      'sur le viaduc de la combe',
    ],
  },
  {
    slug: 'affaire-cendres',
    title: "L'affaire des Cendres",
    summary:
      "Une série d'incendies criminels, un seul indice commun : une carte postale vierge laissée sur place.",
    difficulty: Difficulty.Expert,
    minPlayers: 2,
    maxPlayers: 4,
    estimatedMinutes: 90,
    isPremium: true,
    briefing:
      'Les cinq cartes viennent de la même papeterie, rue des Cendres. Chacune porte au dos un numéro imprimé : 3, 1, 4, 1, 5.',
    question: 'Quel nombre célèbre forment ces chiffres ?',
    acceptedAnswers: ['Pi', '3,1415', '31415'],
  },
];
