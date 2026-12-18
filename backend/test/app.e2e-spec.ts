import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { StorageService } from './../src/storage/storage.service.js';
import { FakeStorage } from './fake-storage.js';

describe('API (e2e)', () => {
  let app: INestApplication<App>;
  const storage = new FakeStorage();
  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    process.env.DATABASE_PATH = ':memory:';
    process.env.ADMIN_EMAILS = 'admin@example.com';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(StorageService)
      .useValue(storage)
      .compile();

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

    for (const name of [
      'admin',
      'scenar',
      'alice',
      'bob',
      'carol',
      'dave',
      'erin',
    ]) {
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          email: `${name}@example.com`,
          password: 'motdepasse',
          displayName: name,
        })
        .expect(201);
      tokens[name] = `Bearer ${res.body.accessToken}`;
      ids[name] = res.body.user.id;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  const as = (who: string) => {
    const http = request(app.getHttpServer());
    const auth = tokens[who];
    return {
      get: (url: string) => http.get(`/api${url}`).set('Authorization', auth),
      post: (url: string, body: object = {}) =>
        http.post(`/api${url}`).set('Authorization', auth).send(body),
      patch: (url: string, body: object) =>
        http.patch(`/api${url}`).set('Authorization', auth).send(body),
      del: (url: string) =>
        http.delete(`/api${url}`).set('Authorization', auth),
    };
  };

  describe('authentification', () => {
    it('refuse les routes protégées sans jeton', async () => {
      await request(app.getHttpServer()).get('/api/cases').expect(401);
    });

    it('connexion, profil et rôle', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ALICE@example.com', password: 'mauvais' })
        .expect(401);
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ALICE@example.com', password: 'motdepasse' })
        .expect(200);
      expect(login.body.user).toMatchObject({
        email: 'alice@example.com',
        role: 'user',
      });
      expect(login.body.user.passwordHash).toBeUndefined();
      const me = await as('admin').get('/auth/me').expect(200);
      expect(me.body.role).toBe('admin');
    });
  });

  describe('rôles', () => {
    it("réserve l'admin et le studio", async () => {
      await as('alice').get('/admin/users').expect(403);
      await as('scenar').get('/studio/cases').expect(403);
    });

    it("l'admin attribue les rôles, pas le sien", async () => {
      await as('admin')
        .patch(`/admin/users/${ids.admin}/role`, { role: 'user' })
        .expect(400);
      await as('admin')
        .patch(`/admin/users/${ids.scenar}/role`, { role: 'pirate' })
        .expect(400);
      const res = await as('admin')
        .patch(`/admin/users/${ids.scenar}/role`, { role: 'scenariste' })
        .expect(200);
      expect(res.body.role).toBe('scenariste');
      // Le nouveau rôle s'applique sans reconnexion.
      await as('scenar').get('/studio/cases').expect(200);
      await as('scenar').get('/admin/users').expect(403);
    });
  });

  describe('studio, activation et partie solo', () => {
    let caseId: string;
    let stepIds: string[];

    it('le scénariste crée une enquête en étapes avec un média', async () => {
      const created = await as('scenar')
        .post('/studio/cases', {
          title: 'Le Chat Noir',
          summary: 'Un cabaret, un coffre vide.',
          difficulty: 'facile',
          minPlayers: 1,
          maxPlayers: 4,
          estimatedMinutes: 15,
        })
        .expect(201);
      caseId = created.body.id;
      expect(created.body).toMatchObject({
        slug: 'le-chat-noir',
        isEnabled: false,
      });

      await as('scenar')
        .post('/studio/cases', {
          title: 'Trop',
          summary: '',
          difficulty: 'facile',
          minPlayers: 1,
          maxPlayers: 5,
          estimatedMinutes: 15,
        })
        .expect(400);

      stepIds = [];
      for (const [title, answer] of [
        ['Le coffre', 'la cle'],
        ['Le coupable', 'Mme Irma'],
      ]) {
        const step = await as('scenar')
          .post(`/studio/cases/${caseId}/steps`, {
            title,
            question: 'Quoi ?',
            acceptedAnswers: [answer],
            hint: 'Cherchez bien',
          })
          .expect(201);
        stepIds.push(step.body.id);
      }

      await as('scenar')
        .post(`/studio/cases/${caseId}/assets`, {
          fileName: 'x.exe',
          mimeType: 'application/x-msdownload',
          size: 10,
        })
        .expect(400);

      const upload = await as('scenar')
        .post(`/studio/cases/${caseId}/assets`, {
          fileName: 'photo.png',
          mimeType: 'image/png',
          size: 1234,
          stepId: stepIds[1],
        })
        .expect(201);
      expect(upload.body.uploadUrl).toContain(`cases/${caseId}/`);
      const assetId = upload.body.asset.id;

      await as('scenar').post(`/studio/assets/${assetId}/confirm`).expect(400);
      storage.put(`cases/${caseId}/${assetId}.png`, {
        size: 1234,
        contentType: 'image/png',
      });
      const confirmed = await as('scenar')
        .post(`/studio/assets/${assetId}/confirm`)
        .expect(200);
      expect(confirmed.body.status).toBe('ready');
    });

    it("l'enquête reste invisible tant qu'un admin ne l'active pas", async () => {
      const list = await as('alice').get('/cases').expect(200);
      expect(
        list.body.find((c: { id: string }) => c.id === caseId),
      ).toBeUndefined();
      await as('alice').get(`/cases/${caseId}`).expect(404);
      await as('scenar')
        .patch(`/admin/cases/${caseId}`, { isEnabled: true })
        .expect(403);
      await as('admin')
        .patch(`/admin/cases/${caseId}`, { isEnabled: true })
        .expect(200);
      const detail = await as('alice').get(`/cases/${caseId}`).expect(200);
      expect(detail.body).toMatchObject({ stepCount: 2, locked: false });
    });

    it('partie solo : étapes débloquées une à une jusqu’à la résolution', async () => {
      const game = await as('alice')
        .post('/games', { caseId, mode: 'solo' })
        .expect(201);
      const gameId = game.body.id;
      expect(game.body).toMatchObject({
        status: 'en_cours',
        progress: { current: 0, total: 2 },
      });

      let dossier = await as('alice')
        .get(`/games/${gameId}/dossier`)
        .expect(200);
      expect(dossier.body.steps).toHaveLength(1);
      expect(dossier.body.steps[0].acceptedAnswers).toBeUndefined();
      expect(dossier.body.assets).toHaveLength(0);

      await as('bob').get(`/games/${gameId}/dossier`).expect(403);
      await as('alice').get(`/games/${gameId}/steps/1/hint`).expect(404);
      const hint = await as('alice')
        .get(`/games/${gameId}/steps/0/hint`)
        .expect(200);
      expect(hint.body.hint).toBe('Cherchez bien');

      const wrong = await as('alice')
        .post(`/games/${gameId}/answer`, {
          position: 0,
          answer: 'le majordome',
        })
        .expect(200);
      expect(wrong.body.correct).toBe(false);
      await as('alice')
        .post(`/games/${gameId}/answer`, { position: 1, answer: 'Mme Irma' })
        .expect(409);
      const right = await as('alice')
        .post(`/games/${gameId}/answer`, { position: 0, answer: 'La Clé !' })
        .expect(200);
      expect(right.body).toMatchObject({
        correct: true,
        game: { progress: { current: 1 } },
      });

      dossier = await as('alice').get(`/games/${gameId}/dossier`).expect(200);
      expect(dossier.body.steps).toHaveLength(2);
      expect(dossier.body.steps[0]).toMatchObject({
        solved: true,
        solvedBy: { displayName: 'alice' },
      });
      expect(dossier.body.assets).toHaveLength(1);
      expect(dossier.body.assets[0].url).toContain('https://s3.test/get/');

      const end = await as('alice')
        .post(`/games/${gameId}/answer`, { position: 1, answer: 'mme irma' })
        .expect(200);
      expect(end.body.game).toMatchObject({
        status: 'resolue',
        progress: { percent: 100 },
      });
    });

    it('tableau de bord', async () => {
      const res = await as('alice').get('/me/dashboard').expect(200);
      expect(res.body.stats).toMatchObject({
        gamesPlayed: 1,
        gamesSolved: 1,
        casesSolved: 1,
        stepsSolvedByMe: 2,
        solvedByDifficulty: { facile: 1 },
      });
      expect(res.body.history).toHaveLength(1);
      expect(res.body.active).toHaveLength(0);
    });

    it('suppression : seulement une fois désactivée, médias compris', async () => {
      await as('scenar').del(`/studio/cases/${caseId}`).expect(409);
      await as('admin')
        .patch(`/admin/cases/${caseId}`, { isEnabled: false })
        .expect(200);
      await as('scenar').del(`/studio/cases/${caseId}`).expect(204);
      expect([...storage.objects.keys()].some((k) => k.includes(caseId))).toBe(
        false,
      );
    });
  });

  describe('premium', () => {
    it('verrouille le contenu premium pour un simple utilisateur', async () => {
      const list = await as('bob').get('/cases').expect(200);
      const premium = list.body.find(
        (c: { isPremium: boolean }) => c.isPremium,
      );
      expect(premium.locked).toBe(true);
      await as('bob')
        .post('/games', { caseId: premium.id, mode: 'solo' })
        .expect(403);

      await as('admin')
        .patch(`/admin/users/${ids.bob}/role`, { role: 'premium' })
        .expect(200);
      const unlocked = await as('bob').get(`/cases/${premium.id}`).expect(200);
      expect(unlocked.body.locked).toBe(false);
      await as('bob')
        .post('/games', { caseId: premium.id, mode: 'solo' })
        .expect(201);
    });
  });

  describe('coopération', () => {
    it('4 joueurs maximum, seul l’hôte lance la partie', async () => {
      const list = await as('bob').get('/cases').expect(200);
      const manor = list.body.find(
        (c: { slug: string }) => c.slug === 'meurtre-au-manoir',
      );
      const game = await as('bob')
        .post('/games', { caseId: manor.id, mode: 'coop' })
        .expect(201);
      const { id, joinCode } = game.body;
      expect(game.body).toMatchObject({
        status: 'lobby',
        maxPlayers: 4,
        isHost: true,
      });
      await as('bob').get(`/games/${id}/dossier`).expect(400);

      for (const who of ['carol', 'dave', 'alice']) {
        await as(who)
          .post('/games/join', { code: joinCode.toLowerCase() })
          .expect(200);
      }
      await as('erin').post('/games/join', { code: joinCode }).expect(400);

      await as('carol').post(`/games/${id}/start`).expect(403);
      await as('bob').post(`/games/${id}/start`).expect(200);

      const res = await as('carol')
        .post(`/games/${id}/answer`, { position: 0, answer: 'par la fenêtre' })
        .expect(200);
      expect(res.body.correct).toBe(true);
      await as('dave')
        .post(`/games/${id}/answer`, { position: 0, answer: 'fenetre' })
        .expect(409);

      const dossier = await as('alice').get(`/games/${id}/dossier`).expect(200);
      expect(dossier.body.steps[0].solvedBy.displayName).toBe('carol');
    });
  });
});
