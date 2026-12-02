/**
 * Characterisation test for the exposure the generated cross-tenant suite found on
 * GET /v1/societies/:id — pinned here so the severity is recorded and a fix is provable.
 *
 * Marked it.failing where the current behaviour is wrong: these flip to passing when the
 * routes are guarded and scoped. Do NOT "fix" by weakening the assertions.
 */
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

import { createE2EApp } from '../support/app';
import { seedTwoSocieties, type Seed } from '../support/seed';

jest.setTimeout(300_000);

let app: INestApplication;
let seed: Seed;

beforeAll(async () => {
  app = await createE2EApp();
  seed = await seedTwoSocieties(app);
});
afterAll(async () => {
  await app?.close();
});

describe('TENANCY-GAP: society routes', () => {
  it('reports what is actually reachable with no token', async () => {
    const http = request(app.getHttpServer());
    const probes = [
      ['GET', `/v1/societies/${seed.b.societyId}`],
      ['GET', `/v1/societies/${seed.b.societyId}/flats`],
      ['GET', '/v1/societies'],
    ] as const;
    for (const [, url] of probes) {
      const res = await request(app.getHttpServer()).get(url);
      // Informational: printed so the finding is in the CI log verbatim.
      console.log(`  no-token ${url} -> ${res.status}`);
    }
    expect(http).toBeDefined();
  });

  it.failing('GET /v1/societies/:id requires authentication', async () => {
    const res = await request(app.getHttpServer()).get(`/v1/societies/${seed.b.societyId}`);
    expect(res.status).toBe(401);
  });

  it.failing("GET /v1/societies/:id does not return another society's record", async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/societies/${seed.b.societyId}`)
      .set('Authorization', `Bearer ${seed.a.admin.token}`);
    expect([403, 404]).toContain(res.status);
  });

  it.failing('GET /v1/societies does not enumerate every society', async () => {
    const res = await request(app.getHttpServer()).get('/v1/societies');
    expect(res.status).toBe(401);
  });

  it.failing('GET /v1/societies/:id/flats requires authentication', async () => {
    const res = await request(app.getHttpServer()).get(`/v1/societies/${seed.b.societyId}/flats`);
    expect(res.status).toBe(401);
  });

  it('GET /v1/societies/:id/flats does at least scope cross-tenant (it does \u2014 pinned so a regression shows)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/societies/${seed.b.societyId}/flats`)
      .set('Authorization', `Bearer ${seed.a.admin.token}`);
    const body = JSON.stringify(res.body ?? '');
    expect(body).not.toContain('B-101');
  });
});
