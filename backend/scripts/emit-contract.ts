/**
 * Emits the two committed API-contract artefacts:
 *
 *   contract/openapi.json        — the OpenAPI document, from the existing @nestjs/swagger
 *                                  decorators (see common/config/swagger.config.ts).
 *   contract/routes.snapshot.txt — one line per route: "METHOD /path | roles=… | perms=…"
 *
 * The snapshot is the refactor safety net. A move that preserves behaviour leaves it
 * byte-identical; a move that silently drops a @Roles or @RequirePermission, or renames a
 * path, shows up as a one-line diff. `pnpm contract:check` fails CI on any drift.
 *
 * Deliberately DB-free: PrismaService is overridden with a stub and lifecycle hooks are
 * never run, so this needs no postgres and no redis. That keeps the CI `contract` job
 * cheap and makes it usable as a pre-commit gate.
 *
 * Keys are sorted and formatting is fixed, because an unstable diff is a gate the team
 * learns to ignore.
 */
import 'reflect-metadata';

import { RequestMethod, VersioningType } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA, VERSION_METADATA } from '@nestjs/common/constants';
import { ModulesContainer, NestContainer } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

// Joi (common/config/env.validation.ts) fails fast on these. Values only need to be
// well-formed — nothing connects.
const ENV_STUB: Record<string, string> = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://contract:contract@127.0.0.1:5432/contract',
  JWT_SECRET: 'contract-emit-jwt-secret-value',
  JWT_REFRESH_SECRET: 'contract-emit-refresh-secret-value',
  REDIS_URL: 'redis://127.0.0.1:6379',
  AWS_REGION: 'ap-south-1',
  SENTRY_DSN: '',
  FIREBASE_SERVICE_ACCOUNT: '',
  SOCKET_IO_REDIS_ADAPTER: 'false',
};
for (const [k, v] of Object.entries(ENV_STUB)) process.env[k] ??= v;

const OUT_DIR = join(__dirname, '..', 'contract');

/** Recursively sort object keys so the emitted JSON diff is stable. */
function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortDeep(v)]),
    );
  }
  return value;
}

const joinPath = (...parts: string[]) =>
  `/${parts
    .flatMap((p) => String(p ?? '').split('/'))
    .filter((p) => p && p !== '/')
    .join('/')}`;

async function main() {
  // Importing AppModule runs its module-level `tryAdd` block, so import it after env is set.
  const { AppModule } = await import('../src/app.module');
  const { PrismaService } = await import('../src/prisma/prisma.service');

  const prismaStub = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'then') return undefined; // not a thenable
        if (prop === '$connect' || prop === '$disconnect') return async () => undefined;
        return new Proxy(() => undefined, { get: () => () => undefined, apply: () => undefined });
      },
    },
  );

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prismaStub)
    .compile();

  const app = moduleRef.createNestApplication({ logger: false });
  // Must match main.container.ts, or every emitted path loses its /v1 prefix.
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  await app.init();

  // ---- openapi.json -------------------------------------------------------
  const { DocumentBuilder } = await import('@nestjs/swagger');
  const cfg = new DocumentBuilder()
    .setTitle('SocietyOS API')
    .setDescription('Backend API for SocietyOS platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, cfg);

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'openapi.json'), `${JSON.stringify(sortDeep(document), null, 2)}\n`);

  // ---- routes.snapshot.txt ------------------------------------------------
  // Read straight off the decorators rather than the Express router: it keeps guard
  // metadata (which the router does not carry) next to the path it protects.
  const { container } = app as unknown as { container: NestContainer };
  const modules: ModulesContainer = container.getModules();

  const lines = new Set<string>();
  for (const nestModule of modules.values()) {
    for (const wrapper of nestModule.controllers.values()) {
      const ctrl = wrapper.metatype;
      if (!ctrl) continue;

      const basePath = Reflect.getMetadata(PATH_METADATA, ctrl) ?? '';
      const classVersion = Reflect.getMetadata(VERSION_METADATA, ctrl);
      const classRoles: string[] = Reflect.getMetadata('roles', ctrl) ?? [];
      const classPerms: string[] = Reflect.getMetadata('required_permissions', ctrl) ?? [];
      const classGuards: unknown[] = Reflect.getMetadata('__guards__', ctrl) ?? [];

      for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
        if (name === 'constructor') continue;
        const handler = ctrl.prototype[name];
        if (typeof handler !== 'function') continue;

        const methodIdx = Reflect.getMetadata(METHOD_METADATA, handler);
        if (methodIdx === undefined) continue; // not a route handler

        const verb = RequestMethod[methodIdx];
        const sub = Reflect.getMetadata(PATH_METADATA, handler) ?? '';
        const version = Reflect.getMetadata(VERSION_METADATA, handler) ?? classVersion ?? '1';
        const roles: string[] = Reflect.getMetadata('roles', handler) ?? classRoles;
        const perms: string[] = Reflect.getMetadata('required_permissions', handler) ?? classPerms;
        // Guards are recorded because roles alone hide the worst failure: a handler with no
        // JwtAuthGuard at all is reachable unauthenticated, and `roles=-` looks identical to
        // a deliberately public route. GET /v1/societies/:id was exactly that.
        const guardNames = [...classGuards, ...(Reflect.getMetadata('__guards__', handler) ?? [])]
          .map((g) =>
            typeof g === 'function'
              ? g.name
              : (g as { constructor?: { name?: string } })?.constructor?.name,
          )
          .filter((n): n is string => !!n);

        const path = joinPath(`v${version}`, String(basePath), String(sub));
        lines.add(
          `${verb.padEnd(6)} ${path} | guards=${[...new Set(guardNames)].sort().join(',') || 'NONE'}` +
            ` | roles=${[...roles].sort().join(',') || '-'}` +
            ` | perms=${[...perms].sort().join(',') || '-'}`,
        );
      }
    }
  }

  const sorted = [...lines].sort();
  writeFileSync(
    join(OUT_DIR, 'routes.snapshot.txt'),
    `# Generated by scripts/emit-contract.ts — do not edit by hand.\n` +
      `# One line per route. A refactor that preserves behaviour leaves this file byte-identical.\n` +
      `# ${sorted.length} routes\n` +
      `${sorted.join('\n')}\n`,
  );

  console.log(`contract: ${sorted.length} routes, ${Object.keys(document.paths).length} paths`);

  // Providers opened redis sockets and retry timers during instantiation; app.close() does
  // not reliably reap them without a live server, so exit explicitly. The artefacts are
  // already flushed to disk by this point.
  await app.close().catch(() => undefined);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
