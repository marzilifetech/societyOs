/**
 * Test environment. Imported for its side effects BEFORE any src/ module, because
 * src/app.module.ts runs a module-level `tryAdd` block and ConfigModule validates with Joi
 * (common/config/env.validation.ts) at import time.
 *
 * Points at a dedicated `societyos_e2e` database. It must never be the dev database: the
 * suite truncates every table between files.
 */
const DB =
  process.env.E2E_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/societyos_e2e';

if (!/(_e2e|_test)(\?|$)/.test(DB)) {
  throw new Error(
    `Refusing to run the e2e suite against ${DB} — the database name must end in _e2e or _test. ` +
      `This guard exists because the suite truncates every table.`,
  );
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: DB,
  JWT_SECRET: 'e2e-jwt-secret-value-not-a-real-secret',
  JWT_REFRESH_SECRET: 'e2e-refresh-secret-value-not-a-real-secret',
  REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://127.0.0.1:6379',
  AWS_REGION: 'ap-south-1',
  AUTH_LOCAL_OTP_ENABLED: 'true',
  OTP_PROVIDER: 'local',
  SENTRY_DSN: '',
  FIREBASE_SERVICE_ACCOUNT: '',
  SOCKET_IO_REDIS_ADAPTER: 'false',
  // The generated suite fires one request per route (570+). Production throttle limits
  // (100/min) would turn that into a wall of 429s that looks like a real failure.
  THROTTLE_LIMIT_DEFAULT: '1000000',
  THROTTLE_LIMIT_AUTH: '1000000',
  THROTTLE_LIMIT_SOS: '1000000',
});

export const E2E_DATABASE_URL = DB;
