import { Difficulty } from './case.entity.js';

interface SeedStep {
  title: string;
  briefing: string;
  question: string;
  acceptedAnswers: string[];
  hint?: string;
}

export interface SeedCase {
  slug: string;
  title: string;
  summary: string;
  difficulty: Difficulty;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: number;
  isPremium: boolean;
  steps: SeedStep[];
}

/** Enquêtes de démonstration, insérées (et activées) au démarrage si absentes. */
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
    steps: [
      {
        title: 'La scène',
        briefing:
          "La salle 4 est intacte, l'alarme n'a pas sonné. Le registre indique que seule une porte a été ouverte cette nuit : celle de la réserve, à 2 h 14.",
        question: 'Par quelle pièce le voleur est-il passé ?',
        acceptedAnswers: ['la reserve', 'reserve'],
        hint: 'Relisez le registre des portes.',
      },
      {
        title: 'Les gardiens',
        briefing:
          'Trois gardiens étaient de service : Marc (ronde du hall), Inès (poste vidéo) et Paul (pause de 2 h à 2 h 30, seul à avoir le badge de la réserve).',
        question: 'Quel gardien a ouvert la réserve ?',
        acceptedAnswers: ['paul'],
      },
    ],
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
    steps: [
      {
        title: 'La pièce close',
        briefing:
          "La bibliothèque était fermée de l'intérieur. La fenêtre est entrouverte, un lierre épais grimpe le long du mur.",
        question: 'Comment le meurtrier est-il sorti ?',
        acceptedAnswers: [
          'par la fenetre',
          'fenetre',
          'le lierre',
          'par le lierre',
        ],
      },
      {
        title: "L'arme",
        briefing:
          'Le légiste relève une trace de poison sur les lèvres. Sur le bureau : une tasse de thé froide et un coupe-papier propre.',
        question: 'Dans quoi était le poison ?',
        acceptedAnswers: ['le the', 'the', 'la tasse', 'tasse de the'],
      },
      {
        title: 'Le coupable',
        briefing:
          'Seule Hélène, la gouvernante, a monté le thé ce soir-là. Elle est aussi la seule à jardiner, et ses gants sont couverts de feuilles de lierre.',
        question: 'Qui est le coupable ?',
        acceptedAnswers: ['helene', 'la gouvernante'],
      },
    ],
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
    steps: [
      {
        title: 'Le wagon 7',
        briefing:
          'Le contrôleur a poinçonné le billet de M. Varga à 23 h 10. À 23 h 40, sa couchette était vide, sa valise toujours là.',
        question: 'Dans quel wagon voyageait M. Varga ?',
        acceptedAnswers: ['7', 'sept', 'wagon 7'],
      },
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
    steps: [
      {
        title: 'Les cartes postales',
        briefing:
          'Les cinq cartes viennent de la même papeterie, rue des Cendres. Chacune porte au dos un numéro imprimé : 3, 1, 4, 1, 5.',
        question: 'Quel nombre célèbre forment ces chiffres ?',
        acceptedAnswers: ['pi', '3 1415', '3,1415', '31415'],
      },
    ],
  },
];
