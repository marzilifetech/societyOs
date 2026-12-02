import './env';

import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

/**
 * Boots the real AppModule against the real e2e database.
 *
 * Mirrors the HTTP setup in src/main.container.ts — URI versioning and the same
 * ValidationPipe options — so a path or a validation rule that works here works in
 * production. The global guards, interceptors and the exception filter come from AppModule's
 * own providers, so they are exercised rather than stubbed. That is the whole point: the
 * suite this replaces asserted against helpers defined inside the test files.
 */
export async function createE2EApp(): Promise<INestApplication> {
  const { AppModule } = await import('../../src/app.module');

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });

  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await app.init();
  return app;
}
