import { hashPassword, verifyPassword } from './password.js';

describe('password', () => {
  it('vérifie le bon mot de passe et rejette les autres', async () => {
    const hash = await hashPassword('secret-123');
    expect(hash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    expect(await verifyPassword('secret-123', hash)).toBe(true);
    expect(await verifyPassword('secret-124', hash)).toBe(false);
  });

  it('produit un sel différent à chaque appel', async () => {
    expect(await hashPassword('a')).not.toBe(await hashPassword('a'));
  });

  it('rejette un hash mal formé', async () => {
    expect(await verifyPassword('a', 'n-importe-quoi')).toBe(false);
  });
});
