/**
 * The environment a load-test server and its seed share — required before
 * anything else (`node -r ./load-env.cjs …`, or the first line of
 * seed-load.ts), so both mint and verify the same tokens against the same
 * throwaway database. See README.md.
 *
 * - The seed truncates every table, so the database name must end in _load,
 *   _test or _e2e, as the e2e suite's own guard requires.
 * - Nothing leaves the machine: push, payment, error-report, storage and
 *   external-auth credentials are blanked, and the run refuses a working
 *   directory with a .env (ConfigModule would load its real credentials for
 *   anything not set here). Run it from this directory.
 * - Redis database 9, so a dev server on the same Redis never picks up the
 *   load run's queued jobs.
 * - NODE_ENV=production, as on the instance: JSON logs at info, which
 *   latency-report.ts reads, and no pretty-printing in the hot path.
 */
const { existsSync } = require('node:fs');
const { join } = require('node:path');

const DEFAULT_DB = 'postgresql://postgres:postgres@localhost:5432/societyos_load_test';
const db = process.env.LOAD_DATABASE_URL || DEFAULT_DB;

if (!/(_load|_test|_e2e)(\?|$)/.test(db)) {
  throw new Error(
    `Refusing ${db}: the load seed truncates every table, so the database name must end in _load, _test or _e2e.`,
  );
}
if (existsSync(join(process.cwd(), '.env'))) {
  throw new Error(
    `Refusing to run in ${process.cwd()}: it has a .env, whose real credentials the server would load. Run from backend/scripts/perf.`,
  );
}

const port = process.env.LOAD_PORT || '3100';

Object.assign(process.env, {
  NODE_ENV: 'production',
  LOG_LEVEL: 'info',
  PORT: port,
  DATABASE_URL: db,
  REDIS_URL: process.env.LOAD_REDIS_URL || 'redis://127.0.0.1:6379/9',
  JWT_SECRET: 'load-test-jwt-secret-not-a-real-secret',
  JWT_REFRESH_SECRET: 'load-test-refresh-secret-not-a-real-secret',
  AWS_REGION: 'ap-south-1',
  CORS_ORIGINS: `http://localhost:${port}`,
  OTP_PROVIDER: 'local',
  AUTH_LOCAL_OTP_ENABLED: 'false',
  SOCKET_IO_REDIS_ADAPTER: 'false',
  // The scenarios are the only clients; production limits would turn the
  // run into a wall of 429s.
  THROTTLE_LIMIT_DEFAULT: '1000000',
  THROTTLE_LIMIT_AUTH: '1000000',
  THROTTLE_LIMIT_SOS: '1000000',
  // Nothing leaves the machine.
  FIREBASE_SERVICE_ACCOUNT: '',
  FIREBASE_SA_BASE64: '',
  APNS_KEY_P8_BASE64: '',
  APNS_KEY_ID: '',
  PUSH_APNS_ENABLED: 'false',
  SENTRY_DSN: '',
  RAZORPAY_KEY_ID: '',
  RAZORPAY_KEY_SECRET: '',
  RAZORPAY_WEBHOOK_SECRET: '',
  AWS_ACCESS_KEY_ID: '',
  AWS_SECRET_ACCESS_KEY: '',
  LAMBDA_NAME: '',
  MARZI_AUTH_BASE_URL: '',
});

module.exports = { LOAD_DATABASE_URL: db };
