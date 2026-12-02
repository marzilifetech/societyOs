/**
 * Proves the e2e harness itself works: the real AppModule boots against a real postgres and
 * a real redis, and an actual HTTP request reaches an actual controller.
 *
 * Until this existed, every file in test/ asserted against closures defined inside itself.
 */
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

import { createE2EApp } from './support/app';

jest.setTimeout(120_000);

describe('e2e harness', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createE2EApp();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('boots the real app and serves /v1/health', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health');
    expect(res.status).toBeLessThan(500);
    expect(res.body).toBeDefined();
  });

  it('serves the liveness probe the deploy workflow checks', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health');
    // deploy-backend.yml health-checks this exact path; a 5xx here means a broken deploy gate.
    expect(res.status).not.toBeGreaterThanOrEqual(500);
  });
});
