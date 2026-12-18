import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    process.env.DATABASE_PATH = ':memory:';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const alice = {
    email: 'Alice@Example.com',
    password: 'motdepasse1',
    displayName: 'Alice',
  };
  const bob = {
    email: 'bob@example.com',
    password: 'motdepasse2',
    displayName: 'Bob',
  };

  it('refuse les routes protégées sans jeton', async () => {
    await http().get('/api/cases').expect(401);
    await http().get('/api/auth/me').expect(401);
  });

  it('inscription, connexion et profil', async () => {
    const reg = await http().post('/api/auth/register').send(alice).expect(201);
    expect(reg.body.user).toMatchObject({
      email: 'alice@example.com',
      displayName: 'Alice',
    });
    expect(reg.body.user.passwordHash).toBeUndefined();
    expect(reg.body.accessToken).toEqual(expect.any(String));

    await http().post('/api/auth/register').send(alice).expect(409);

    await http()
      .post('/api/auth/login')
      .send({ email: alice.email, password: 'mauvais-mdp' })
      .expect(401);

    const login = await http()
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: alice.password })
      .expect(200);

    const me = await http()
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.email).toBe('alice@example.com');
  });

  it('valide les données d’inscription', async () => {
    await http()
      .post('/api/auth/register')
      .send({ email: 'pas-un-email', password: 'court', displayName: 'X' })
      .expect(400);
  });

  it('crée une partie coop et la rejoint avec le code', async () => {
    const a = await http()
      .post('/api/auth/login')
      .send({ email: alice.email, password: alice.password })
      .expect(200);
    const b = await http().post('/api/auth/register').send(bob).expect(201);
    const tokenA = `Bearer ${a.body.accessToken}`;
    const tokenB = `Bearer ${b.body.accessToken}`;

    const cases = await http()
      .get('/api/cases')
      .set('Authorization', tokenA)
      .expect(200);
    expect(cases.body.length).toBeGreaterThan(0);
    const coopCase = cases.body.find(
      (c: { maxPlayers: number }) => c.maxPlayers >= 2,
    );

    const game = await http()
      .post('/api/games')
      .set('Authorization', tokenA)
      .send({ caseId: coopCase.id, mode: 'coop' })
      .expect(201);
    expect(game.body.joinCode).toMatch(/^[A-Z0-9]{6}$/);

    await http()
      .get(`/api/games/${game.body.id}`)
      .set('Authorization', tokenB)
      .expect(403);

    const joined = await http()
      .post('/api/games/join')
      .set('Authorization', tokenB)
      .send({ code: game.body.joinCode.toLowerCase() })
      .expect(200);
    expect(joined.body.players).toHaveLength(2);

    const mine = await http()
      .get('/api/games')
      .set('Authorization', tokenB)
      .expect(200);
    expect(mine.body).toHaveLength(1);
    expect(mine.body[0].players).toHaveLength(2);
  });
});
