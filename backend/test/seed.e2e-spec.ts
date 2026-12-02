/** Proves the fixture itself: two real societies, real users, tokens the real guards accept. */
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

import { createE2EApp } from './support/app';
import { seedTwoSocieties, type Seed } from './support/seed';

describe('two-society fixture', () => {
  let app: INestApplication;
  let seed: Seed;

  beforeAll(async () => {
    app = await createE2EApp();
    seed = await seedTwoSocieties(app);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('seeds two distinct societies', () => {
    expect(seed.a.societyId).not.toEqual(seed.b.societyId);
  });

  it('mints a token the real JwtStrategy + guards accept', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/admin/dashboard/stats')
      .set('Authorization', `Bearer ${seed.a.admin.token}`);
    // 200 or a domain error is fine. 401/403 would mean the fixture cannot authenticate,
    // which makes every authorisation assertion in the generated suite meaningless.
    expect([401, 403]).not.toContain(res.status);
  });

  it('rejects a request with no token', async () => {
    const res = await request(app.getHttpServer()).get('/v1/admin/dashboard/stats');
    expect(res.status).toBe(401);
  });
});
