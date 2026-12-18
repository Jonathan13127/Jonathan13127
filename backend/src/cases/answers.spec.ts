import { isAcceptedAnswer, normalizeAnswer } from './answers.js';

describe('answers', () => {
  it('ignore casse, accents, ponctuation et espaces', () => {
    expect(normalizeAnswer('  Le Gardien  de NUIT ! ')).toBe(
      'le gardien de nuit',
    );
    expect(normalizeAnswer('Hélène-Marie')).toBe('helene marie');
  });

  it('accepte une des réponses prévues', () => {
    expect(isAcceptedAnswer('helene', ['Hélène', 'la gouvernante'])).toBe(true);
    expect(
      isAcceptedAnswer('La Gouvernante.', ['Hélène', 'la gouvernante']),
    ).toBe(true);
    expect(isAcceptedAnswer('le majordome', ['Hélène'])).toBe(false);
  });

  it('refuse une réponse vide', () => {
    expect(isAcceptedAnswer('  !! ', ['!!'])).toBe(false);
  });
});
