import { ConfigService } from '@nestjs/config';
import { Role } from '@enquetes/shared';
import { SYSTEM_ACTOR } from '../audit/audit-context.js';
import { verifyPassword } from '../auth/password.js';
import { DefaultAdminService } from './default-admin.service.js';
import type { UsersService } from './users.service.js';

function setup(
  env: Record<string, string>,
  state: { hasAdmin?: boolean; existing?: object } = {},
) {
  const users = {
    hasAdmin: vi.fn().mockResolvedValue(state.hasAdmin ?? false),
    findByEmail: vi.fn().mockResolvedValue(state.existing ?? null),
    setRole: vi.fn().mockResolvedValue(state.existing ?? null),
    create: vi.fn((data: { email: string }) => Promise.resolve(data)),
  };
  const service = new DefaultAdminService(
    users as unknown as UsersService,
    new ConfigService(env),
  );
  return { service, users };
}

describe('DefaultAdminService', () => {
  it('crée un admin avec un mot de passe aléatoire quand aucun admin n’existe', async () => {
    const { service, users } = setup({});
    await service.onApplicationBootstrap();

    expect(users.create).toHaveBeenCalledOnce();
    const [data, options] = users.create.mock.calls[0] as unknown as [
      { email: string; displayName: string; passwordHash: string },
      unknown,
    ];
    expect(data.email).toBe('admin@enquetes.local');
    expect(data.displayName).toBe('Administrateur');
    expect(data.passwordHash).toMatch(/^scrypt\$/);
    expect(options).toEqual({ role: Role.Admin, actor: SYSTEM_ACTOR });
  });

  it('utilise les identifiants fournis par la configuration', async () => {
    const { service, users } = setup({
      DEFAULT_ADMIN_EMAIL: 'chef@exemple.fr',
      DEFAULT_ADMIN_PASSWORD: 'un-mot-de-passe-long',
      DEFAULT_ADMIN_NAME: 'Chef',
    });
    await service.onApplicationBootstrap();

    const [data] = users.create.mock.calls[0] as unknown as [
      { email: string; displayName: string; passwordHash: string },
    ];
    expect(data.email).toBe('chef@exemple.fr');
    expect(data.displayName).toBe('Chef');
    expect(
      await verifyPassword('un-mot-de-passe-long', data.passwordHash),
    ).toBe(true);
  });

  it('ne fait rien si un admin existe déjà', async () => {
    const { service, users } = setup({}, { hasAdmin: true });
    await service.onApplicationBootstrap();
    expect(users.create).not.toHaveBeenCalled();
    expect(users.setRole).not.toHaveBeenCalled();
  });

  it('ne fait rien si DEFAULT_ADMIN_EMAIL est vide', async () => {
    const { service, users } = setup({ DEFAULT_ADMIN_EMAIL: '' });
    await service.onApplicationBootstrap();
    expect(users.hasAdmin).not.toHaveBeenCalled();
    expect(users.create).not.toHaveBeenCalled();
  });

  it('promeut le compte existant au lieu de le recréer', async () => {
    const { service, users } = setup(
      {},
      { existing: { id: 'u1', email: 'admin@enquetes.local' } },
    );
    await service.onApplicationBootstrap();
    expect(users.setRole).toHaveBeenCalledWith('u1', Role.Admin, SYSTEM_ACTOR);
    expect(users.create).not.toHaveBeenCalled();
  });

  it('refuse un mot de passe trop court', async () => {
    const { service, users } = setup({ DEFAULT_ADMIN_PASSWORD: 'court' });
    await expect(service.onApplicationBootstrap()).rejects.toThrow(
      /12 caractères/,
    );
    expect(users.create).not.toHaveBeenCalled();
  });
});
