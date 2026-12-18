import { Test } from '@nestjs/testing';
import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

describe('Waypoint API (e2e)', () => {
  let app: INestApplication<App>;
  const fetchMock = vi.fn();

  beforeAll(() => {
    process.env.DB_PATH = ':memory:';
    vi.stubGlobal('fetch', fetchMock);
  });

  beforeEach(async () => {
    fetchMock.mockReset();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it('creates, lists and deletes favorites', async () => {
    const server = app.getHttpServer();
    const created = await request(server)
      .post('/api/favorites')
      .send({ name: 'Plage', lon: -80.13, lat: 25.79 })
      .expect(201);
    expect(created.body).toMatchObject({ id: 1, name: 'Plage', label: '', lon: -80.13, lat: 25.79 });

    const list = await request(server).get('/api/favorites').expect(200);
    expect(list.body).toHaveLength(1);

    await request(server).delete('/api/favorites/1').expect(204);
    await request(server).delete('/api/favorites/1').expect(404);
  });

  it('rejects an invalid favorite', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/favorites')
      .send({ name: '', lon: 500, lat: 0 })
      .expect(400);
    expect(res.body.message.join(' ')).toMatch(/name/);
  });

  it('maps Photon results to places', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        features: [
          {
            geometry: { coordinates: [2.2945, 48.8584] },
            properties: { osm_id: 5013364, osm_type: 'W', name: 'Tour Eiffel', postcode: '75007', city: 'Paris', country: 'France', osm_value: 'attraction' },
          },
        ],
      }),
    );
    const res = await request(app.getHttpServer()).get('/api/search?q=tour%20eiffel').expect(200);
    expect(res.body).toEqual([
      { id: 'W5013364', name: 'Tour Eiffel', label: '75007 Paris, France', type: 'attraction', lon: 2.2945, lat: 48.8584 },
    ]);
    expect(String(fetchMock.mock.calls[0][0])).toContain('q=tour+eiffel');
  });

  it('returns the OSRM route and validates coordinates', async () => {
    const geometry = { type: 'LineString', coordinates: [[2.29, 48.85], [2.35, 48.86]] };
    fetchMock.mockResolvedValue(Response.json({ code: 'Ok', routes: [{ distance: 5400, duration: 720, geometry }] }));
    const res = await request(app.getHttpServer()).get('/api/route?from=2.29,48.85&to=2.35,48.86').expect(200);
    expect(res.body).toEqual({ distance: 5400, duration: 720, geometry });
    expect(String(fetchMock.mock.calls[0][0])).toContain('/route/v1/driving/2.29,48.85;2.35,48.86');

    await request(app.getHttpServer()).get('/api/route?from=abc&to=2.35,48.86').expect(400);
  });

  it('turns an upstream failure into 502', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await request(app.getHttpServer()).get('/api/search?q=paris').expect(502);
  });
});
