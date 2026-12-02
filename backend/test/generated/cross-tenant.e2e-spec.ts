/**
 * Generated cross-tenant isolation suite — the gate this repo did not have.
 *
 * For every single-parameter route in the committed manifest, it asks society A's ADMIN to
 * fetch society B's resource by id. A 200 means A read B's data: a tenant leak. A 403 or 404
 * is correct. Routes whose parameter is an unrelated entity type simply 404, so they pass
 * without needing per-route configuration.
 *
 * This is the shape of defect the Oct-2026 audit recorded four times (B-01 PII via
 * `include: { user: true }`, B-05 unscoped findUnique, B-08 cross-society audit log, B-12
 * unscoped SOS cancel) and that the previous `multi-tenant-isolation.e2e-spec.ts` could never
 * have caught, because it asserted against a helper defined inside itself.
 *
 * Read-only by construction: GET only. Mutating verbs are deliberately excluded so the suite
 * cannot corrupt the fixture mid-run or mask a leak behind a write failure.
 */
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

import { createE2EApp } from '../support/app';
import { loadRoutes } from '../support/routes';
import { isKnownGap } from '../support/tenancy-gaps';
import { seedTwoSocieties, type Seed } from '../support/seed';

jest.setTimeout(600_000);

let app: INestApplication;
let seed: Seed;

beforeAll(async () => {
  app = await createE2EApp();
  seed = await seedTwoSocieties(app);
});

afterAll(async () => {
  await app?.close();
});

const candidates = loadRoutes().filter((r) => r.method === 'GET' && r.params.length === 1);

describe(`cross-tenant reads (${candidates.length} single-param GET routes)`, () => {
  it('has routes to check', () => {
    expect(candidates.length).toBeGreaterThan(0);
  });

  describe.each(candidates.map((r) => [`${r.method} ${r.path}`, r] as const))(
    '%s',
    (_label, route) => {
      const gap = isKnownGap(route.method, route.path);
      // A known, recorded gap must not mask a NEW regression elsewhere, so it is reported
      // rather than asserted. See support/tenancy-gaps.ts — that list may only shrink.
      const assertIsolated = gap ? it.failing : it;

      assertIsolated("society A's admin cannot read society B's resource", async () => {
        // Try each of B's real ids. Anything that is not B's entity type 404s, which passes.
        const bIds = [seed.b.residentId, seed.b.flatId, seed.b.staffMemberId, seed.b.societyId];
        const leaks: string[] = [];

        for (const id of bIds) {
          const url = route.path.replace(/:([A-Za-z0-9_]+)/, id);
          const res = await request(app.getHttpServer())
            .get(url)
            .set('Authorization', `Bearer ${seed.a.admin.token}`);

          if (res.status === 200) {
            const body = JSON.stringify(res.body ?? '');
            // A 200 with an empty/null payload is a scoped-but-permissive handler, not a leak.
            const empty =
              body === '{}' ||
              /"data":\s*(null|\[\])/.test(body) ||
              body === '' ||
              body === 'null';
            if (!empty) leaks.push(`${url} -> 200 ${body.slice(0, 160)}`);
          }
        }

        expect(leaks).toEqual([]);
      });
    },
  );
});
