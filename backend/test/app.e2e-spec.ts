import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import type {
  AuditEntryView,
  GamePresence,
  GameUpdate,
  Page,
  SubscribeAck,
} from '@enquetes/shared';
import type { AddressInfo, Server } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';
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
    process.env.DEFAULT_ADMIN_PASSWORD = 'admin-par-defaut-e2e';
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
    // Écoute sur un port libre : nécessaire au WebSocket.
    await app.listen(0);

    for (const name of [
      'admin',
      'scenar',
      'alice',
      'bob',
      'carol',
      'dave',
      'erin',
      'relec',
      'zoe',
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

  describe('cycle de vie du dossier, partie solo et historique', () => {
    let caseId: string;
    let stepIds: string[];

    const history = async (who = 'relec') =>
      (await as(who).get(`/audit?targetId=${caseId}`).expect(200))
        .body as Page<AuditEntryView>;

    it('le scénariste crée un dossier en écriture, en étapes, avec un média', async () => {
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
        status: 'EnEcriture',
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

      // Modification sans effet : rien à journaliser.
      await as('scenar')
        .patch(`/studio/cases/${caseId}`, { title: 'Le Chat Noir' })
        .expect(200);
    });

    it('relecture : refus motivé, correction, puis approbation', async () => {
      await as('admin')
        .patch(`/admin/users/${ids.relec}/role`, { role: 'relecteur' })
        .expect(200);
      const studio = await as('relec')
        .get(`/studio/cases/${caseId}`)
        .expect(200);
      expect(studio.body.allowedTransitions).toEqual([]);
      await as('relec')
        .patch(`/studio/cases/${caseId}`, { title: 'Pirate' })
        .expect(403);

      // Pas de publication directe depuis l'écriture.
      await as('admin')
        .post(`/studio/cases/${caseId}/status`, { status: 'Active' })
        .expect(409);
      await as('scenar')
        .post(`/studio/cases/${caseId}/status`, { status: 'EnRelecture' })
        .expect(200);

      // En relecture, le contenu est figé et reste invisible des joueurs.
      await as('scenar')
        .patch(`/studio/steps/${stepIds[0]}`, { hint: 'Regardez le tapis' })
        .expect(409);
      await as('alice').get(`/cases/${caseId}`).expect(404);
      await as('scenar')
        .post(`/studio/cases/${caseId}/status`, { status: 'Active' })
        .expect(403);

      const rejected = await as('relec')
        .post(`/studio/cases/${caseId}/status`, {
          status: 'EnEcriture',
          comment: "L'indice de l'étape 1 est trop vague",
        })
        .expect(200);
      expect(rejected.body.status).toBe('EnEcriture');

      await as('scenar')
        .patch(`/studio/steps/${stepIds[0]}`, { hint: 'Regardez le tapis' })
        .expect(200);
      await as('scenar')
        .post(`/studio/cases/${caseId}/status`, { status: 'EnRelecture' })
        .expect(200);
      const approved = await as('relec')
        .post(`/studio/cases/${caseId}/status`, { status: 'Active' })
        .expect(200);
      expect(approved.body).toMatchObject({
        status: 'Active',
        allowedTransitions: [],
      });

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
      expect(hint.body.hint).toBe('Regardez le tapis');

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

    it('désactivation, réouverture (parties closes) puis suppression', async () => {
      const open = await as('bob')
        .post('/games', { caseId, mode: 'solo' })
        .expect(201);

      await as('scenar').del(`/studio/cases/${caseId}`).expect(409);
      await as('relec')
        .post(`/studio/cases/${caseId}/status`, { status: 'Inactive' })
        .expect(403);
      await as('admin')
        .post(`/studio/cases/${caseId}/status`, { status: 'Inactive' })
        .expect(200);
      const list = await as('alice').get('/cases').expect(200);
      expect(
        list.body.find((c: { id: string }) => c.id === caseId),
      ).toBeUndefined();
      // Les parties déjà lancées continuent tant que le dossier est inactif.
      await as('bob').get(`/games/${open.body.id}/dossier`).expect(200);

      await as('scenar')
        .post(`/studio/cases/${caseId}/status`, { status: 'EnEcriture' })
        .expect(200);
      const closed = await as('bob').get(`/games/${open.body.id}`).expect(200);
      expect(closed.body.status).toBe('abandonnee');

      await as('scenar').del(`/studio/cases/${caseId}`).expect(204);
      expect([...storage.objects.keys()].some((k) => k.includes(caseId))).toBe(
        false,
      );
    });

    it("l'historique trace chaque action, avec auteur, date et détail", async () => {
      const { items, total } = await history();
      const events = items.map((i) => i.event).reverse();
      expect(events).toEqual([
        'dossier.creation',
        'dossier.mise_a_jour', // étape 1
        'dossier.mise_a_jour', // étape 2
        'dossier.mise_a_jour', // média
        'dossier.changement_statut', // soumission
        'dossier.changement_statut', // refus
        'dossier.mise_a_jour', // indice corrigé
        'dossier.changement_statut', // nouvelle soumission
        'dossier.changement_statut', // approbation
        'dossier.changement_statut', // désactivation
        'dossier.changement_statut', // réouverture
        'dossier.suppression',
      ]);
      expect(total).toBe(12);

      const chronological = [...items].reverse();
      expect(chronological[0]).toMatchObject({
        actor: { id: ids.scenar, name: 'scenar' },
        details: { status: 'EnEcriture' },
      });
      expect(chronological[3].details).toMatchObject({
        action: 'media.ajout',
        kind: 'image',
        fileName: 'photo.png',
        stepId: stepIds[1],
      });
      expect(chronological[5]).toMatchObject({
        actor: { id: ids.relec },
        details: {
          from: 'EnRelecture',
          to: 'EnEcriture',
          comment: "L'indice de l'étape 1 est trop vague",
        },
      });
      expect(chronological[6].details).toMatchObject({
        action: 'etape.modification',
        changes: { hint: { from: 'Cherchez bien', to: 'Regardez le tapis' } },
      });
      expect(chronological[10].details).toMatchObject({
        from: 'Inactive',
        to: 'EnEcriture',
        gamesAbandoned: 1,
      });
      for (const item of items) {
        expect(item).toMatchObject({
          targetId: caseId,
          targetLabel: 'Le Chat Noir',
        });
        expect(Date.parse(item.occurredAt)).not.toBeNaN();
      }

      const statusOnly = await as('scenar')
        .get(
          `/audit?targetId=${caseId}&event=dossier.changement_statut&limit=2`,
        )
        .expect(200);
      expect(statusOnly.body).toMatchObject({ total: 6, limit: 2 });
      expect(statusOnly.body.items).toHaveLength(2);
    });

    it("l'historique est en ajout seul et réservé au back-office", async () => {
      await as('alice').get('/audit').expect(403);
      await as('relec').get('/audit?targetType=compte').expect(403);
      await as('relec').get('/audit?event=compte.creation').expect(403);
      await as('admin').get('/audit?limit=500').expect(400);

      const db = app.get(DataSource);
      await expect(
        db.query(`UPDATE audit_log SET actorName = 'x'`),
      ).rejects.toThrow(/ajout seul/);
      await expect(db.query('DELETE FROM audit_log')).rejects.toThrow(
        /ajout seul/,
      );
    });
  });

  describe('comptes', () => {
    it('création, changement de rôle et suppression sont journalisés', async () => {
      await as('admin').del(`/admin/users/${ids.admin}`).expect(400);
      await as('scenar').del(`/admin/users/${ids.zoe}`).expect(403);
      await as('admin')
        .patch(`/admin/users/${ids.zoe}/role`, { role: 'premium' })
        .expect(200);
      await as('admin').del(`/admin/users/${ids.zoe}`).expect(204);
      await as('admin').del(`/admin/users/${ids.zoe}`).expect(404);
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'zoe@example.com', password: 'motdepasse' })
        .expect(401);

      const res = await as('admin')
        .get(`/audit?targetType=compte&targetId=${ids.zoe}`)
        .expect(200);
      const items = [...res.body.items].reverse();
      expect(items.map((i: { event: string }) => i.event)).toEqual([
        'compte.creation',
        'compte.changement_role',
        'compte.suppression',
      ]);
      expect(items[0]).toMatchObject({
        actor: { id: ids.zoe, name: 'zoe' },
        details: { role: 'user' },
      });
      expect(items[1]).toMatchObject({
        actor: { id: ids.admin, name: 'admin', role: 'admin' },
        details: { from: 'user', to: 'premium' },
      });
      expect(items[2]).toMatchObject({
        targetLabel: 'zoe',
        actor: { id: ids.admin },
      });

      // Le premier admin, promu au démarrage, l'est dès la création du compte.
      const admin = await as('admin')
        .get(`/audit?targetId=${ids.admin}`)
        .expect(200);
      expect(admin.body.items[0].details).toEqual({ role: 'admin' });
    });

    it('crée un admin par défaut au premier démarrage', async () => {
      const login = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'admin@enquetes.local',
          password: 'admin-par-defaut-e2e',
        })
        .expect(200);
      expect(login.body.user).toMatchObject({
        displayName: 'Administrateur',
        role: 'admin',
      });

      const history = await as('admin')
        .get(`/audit?targetId=${login.body.user.id}`)
        .expect(200);
      expect(history.body.items).toHaveLength(1);
      expect(history.body.items[0]).toMatchObject({
        event: 'compte.creation',
        details: { role: 'admin' },
        actor: { id: null, name: 'Système' },
      });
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
  describe('paramètres coop (global puis par enquête)', () => {
    let manorId: string;
    let lobby: { id: string; joinCode: string };

    it('lecture pour tous, écriture réservée aux admins', async () => {
      const list = await as('erin').get('/cases').expect(200);
      const manor = list.body.find(
        (c: { slug: string }) => c.slug === 'meurtre-au-manoir',
      );
      manorId = manor.id;
      expect(manor).toMatchObject({ coopEnabled: true, coopAvailable: true });
      const musee = list.body.find(
        (c: { slug: string }) => c.slug === 'le-vol-du-musee',
      );
      expect(musee.coopAvailable).toBe(true);

      const settings = await as('erin').get('/settings').expect(200);
      expect(settings.body).toEqual({ coopEnabled: true });
      await as('erin')
        .patch('/admin/settings', { coopEnabled: false })
        .expect(403);
      await as('admin')
        .patch('/admin/settings', { coopEnabled: 'non' })
        .expect(400);
      await as('scenar')
        .patch(`/admin/cases/${manorId}/settings`, { coopEnabled: false })
        .expect(403);

      const game = await as('erin')
        .post('/games', { caseId: manorId, mode: 'coop' })
        .expect(201);
      lobby = game.body;
    });

    it('coop globale éteinte : aucune enquête en coop, le solo continue', async () => {
      const off = await as('admin')
        .patch('/admin/settings', { coopEnabled: false })
        .expect(200);
      expect(off.body).toEqual({ coopEnabled: false });

      const list = await as('erin').get('/cases').expect(200);
      for (const c of list.body as { coopAvailable: boolean }[]) {
        expect(c.coopAvailable).toBe(false);
      }
      const refused = await as('erin')
        .post('/games', { caseId: manorId, mode: 'coop' })
        .expect(403);
      expect(refused.body.message).toBe('Le mode coop est désactivé');
      await as('dave')
        .post('/games/join', { code: lobby.joinCode })
        .expect(403);
      await as('erin').post(`/games/${lobby.id}/start`).expect(403);
      await as('erin')
        .post('/games', { caseId: manorId, mode: 'solo' })
        .expect(201);

      // Le réglage de l'enquête ne suffit pas sans l'interrupteur global.
      await as('admin')
        .patch(`/admin/cases/${manorId}/settings`, { coopEnabled: true })
        .expect(200);
      await as('erin')
        .post('/games', { caseId: manorId, mode: 'coop' })
        .expect(403);

      await as('admin')
        .patch('/admin/settings', { coopEnabled: true })
        .expect(200);
    });

    it('coop globale allumée : le réglage de l’enquête décide', async () => {
      const off = await as('admin')
        .patch(`/admin/cases/${manorId}/settings`, { coopEnabled: false })
        .expect(200);
      expect(off.body.coopEnabled).toBe(false);

      const manor = await as('erin').get(`/cases/${manorId}`).expect(200);
      expect(manor.body).toMatchObject({
        coopEnabled: false,
        coopAvailable: false,
      });
      const refused = await as('erin')
        .post('/games', { caseId: manorId, mode: 'coop' })
        .expect(403);
      expect(refused.body.message).toBe(
        'Le mode coop est désactivé pour cette enquête',
      );
      await as('dave')
        .post('/games/join', { code: lobby.joinCode })
        .expect(403);
      // Les autres enquêtes restent jouables en coop.
      const list = await as('erin').get('/cases').expect(200);
      const musee = list.body.find(
        (c: { slug: string }) => c.slug === 'le-vol-du-musee',
      );
      expect(musee.coopAvailable).toBe(true);

      await as('admin')
        .patch(`/admin/cases/${manorId}/settings`, { coopEnabled: true })
        .expect(200);
      await as('dave')
        .post('/games/join', { code: lobby.joinCode })
        .expect(200);
    });

    it('chaque changement est journalisé', async () => {
      const global = await as('admin')
        .get('/audit?targetType=parametre')
        .expect(200);
      expect(global.body.total).toBe(2);
      expect(global.body.items[0]).toMatchObject({
        event: 'parametre.modification',
        targetType: 'parametre',
        targetId: 'coopEnabled',
        details: { from: false, to: true },
        actor: { id: ids.admin },
      });
      await as('admin').get('/audit?targetId=coopEnabled').expect(200);
      await as('relec').get('/audit?targetType=parametre').expect(403);
      await as('relec').get('/audit?event=parametre.modification').expect(403);

      const manor = await as('admin')
        .get(`/audit?targetId=${manorId}&event=dossier.mise_a_jour`)
        .expect(200);
      expect(manor.body.items[0].details).toEqual({
        action: 'parametres',
        changes: { coopEnabled: { from: false, to: true } },
      });
      // Pas de doublon quand la valeur ne change pas.
      await as('admin')
        .patch('/admin/settings', { coopEnabled: true })
        .expect(200);
      const again = await as('admin').get('/audit?targetType=parametre');
      expect(again.body.total).toBe(2);
    });
  });

  describe('temps réel (WebSocket)', () => {
    const sockets: Socket[] = [];
    const url = () =>
      `http://localhost:${((app.getHttpServer() as unknown as Server).address() as AddressInfo).port}/games`;

    const connect = (token?: string) =>
      new Promise<Socket>((resolve, reject) => {
        const socket = io(url(), {
          auth: token ? { token: token.replace('Bearer ', '') } : {},
          transports: ['websocket'],
          reconnection: false,
        });
        sockets.push(socket);
        socket.once('connect', () => resolve(socket));
        socket.once('connect_error', reject);
      });

    const subscribe = (socket: Socket, gameId: string) =>
      socket.emitWithAck('game:subscribe', { gameId }) as Promise<SubscribeAck>;

    const next = <T>(
      socket: Socket,
      event: string,
      match: (payload: T) => boolean = () => true,
    ) =>
      new Promise<T>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`${event} attendu`)),
          2000,
        );
        const handler = (payload: T) => {
          if (!match(payload)) return;
          clearTimeout(timer);
          socket.off(event, handler);
          resolve(payload);
        };
        socket.on(event, handler);
      });

    afterAll(() => sockets.forEach((s) => s.disconnect()));

    it('refuse une connexion sans jeton valide', async () => {
      await expect(connect()).rejects.toThrow('Non authentifié');
      await expect(connect('Bearer faux')).rejects.toThrow('Non authentifié');
    });

    it('les coéquipiers voient en direct arrivées, réponses, indices et étapes', async () => {
      const list = await as('erin').get('/cases').expect(200);
      const manor = list.body.find(
        (c: { slug: string }) => c.slug === 'meurtre-au-manoir',
      );
      const game = await as('erin')
        .post('/games', { caseId: manor.id, mode: 'coop' })
        .expect(201);
      const { id, joinCode } = game.body;

      const erin = await connect(tokens.erin);
      const carol = await connect(tokens.carol);
      const presence = next<GamePresence>(erin, 'game:presence');
      expect(await subscribe(erin, id)).toEqual({ ok: true });
      expect((await presence).online).toEqual([ids.erin]);
      // Pas joueur de la partie : abonnement refusé.
      expect(await subscribe(carol, id)).toMatchObject({ ok: false });
      expect(await subscribe(carol, 'pas-un-uuid')).toMatchObject({
        ok: false,
      });

      const joined = next<GameUpdate>(erin, 'game:update');
      await as('carol').post('/games/join', { code: joinCode }).expect(200);
      expect(await joined).toMatchObject({
        gameId: id,
        type: 'PlayerJoined',
        actor: { id: ids.carol, displayName: 'carol' },
      });

      const both = next<GamePresence>(
        erin,
        'game:presence',
        (p) => p.online.length === 2,
      );
      expect(await subscribe(carol, id)).toEqual({ ok: true });
      expect((await both).online.sort()).toEqual([ids.erin, ids.carol].sort());

      const started = next<GameUpdate>(carol, 'game:update');
      await as('erin').post(`/games/${id}/start`).expect(200);
      expect(await started).toMatchObject({
        type: 'Started',
        actor: { id: ids.erin },
      });

      const wrong = next<GameUpdate>(erin, 'game:update');
      await as('carol')
        .post(`/games/${id}/answer`, { position: 0, answer: ' par la porte ' })
        .expect(200);
      expect(await wrong).toMatchObject({
        type: 'WrongAnswer',
        position: 0,
        answer: 'par la porte',
        actor: { id: ids.carol },
      });

      const hint = next<GameUpdate>(carol, 'game:update');
      await as('erin').get(`/games/${id}/steps/0/hint`).expect(200);
      expect(await hint).toMatchObject({
        type: 'HintUsed',
        position: 0,
        hint: null,
      });

      const solved = next<GameUpdate>(erin, 'game:update');
      await as('carol')
        .post(`/games/${id}/answer`, { position: 0, answer: 'le lierre' })
        .expect(200);
      expect(await solved).toMatchObject({
        type: 'StepSolved',
        position: 0,
        finished: false,
        actor: { id: ids.carol },
      });

      const left = next<GamePresence>(
        erin,
        'game:presence',
        (p) => p.online.length === 1,
      );
      carol.disconnect();
      expect((await left).online).toEqual([ids.erin]);

      const abandoned = next<GameUpdate>(erin, 'game:update');
      await as('erin').post(`/games/${id}/abandon`).expect(200);
      expect((await abandoned).type).toBe('Abandoned');
    });
  });
});
