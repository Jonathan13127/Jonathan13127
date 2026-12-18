/** Normalise une réponse : casse, accents, ponctuation et espaces ignorés. */
export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isAcceptedAnswer(answer: string, accepted: string[]): boolean {
  const given = normalizeAnswer(answer);
  return given.length > 0 && accepted.some((a) => normalizeAnswer(a) === given);
}
