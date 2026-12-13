// Merges one secret into the backend's Secrets Manager JSON and renders the
// container's env file from it, for infra/instance/set-*.sh.
//
//   SECRET_VALUE=… node env-secret.mjs <secret.json> <out.json> <out.env> <NAME>
//
// The value comes from the environment, never argv (visible in `ps`), and is
// never printed: an error names the setting, not its value. Both outputs are
// written 600, and nothing is written when the value is refused.
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NAME = /^[A-Z][A-Z0-9_]*$/;

/** The secret with `name` set to `value`; an existing key keeps its place. */
export function mergeSecret(secret, name, value) {
  if (!NAME.test(name)) throw new Error(`not an env var name: ${name}`);
  if (typeof value !== 'string' || value.length === 0) throw new Error(`${name} is empty`);
  // A space or newline would split the env file line, or inject another setting.
  if (/\s/.test(value)) throw new Error(`${name} contains whitespace`);
  return { ...secret, [name]: value };
}

/** The secret JSON; a parse error is reported without quoting it (it holds other secrets). */
export function parseSecret(text) {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // Fall through: V8's message would quote part of the secret.
  }
  throw new Error('the secret is not a JSON object');
}

/** One KEY=value line per setting, as docker compose's env_file reads it. */
export function toEnvFile(secret) {
  return Object.entries(secret)
    .map(([k, v]) => `${k}=${v}\n`)
    .join('');
}

function writePrivate(path, text) {
  writeFileSync(path, text, { mode: 0o600 });
  // writeFileSync's mode applies only when it creates the file.
  chmodSync(path, 0o600);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [input, outJson, outEnv, name] = process.argv.slice(2);
  if (!input || !outJson || !outEnv || !name) {
    console.error(
      'usage: SECRET_VALUE=… node env-secret.mjs <secret.json> <out.json> <out.env> <NAME>',
    );
    process.exit(2);
  }
  try {
    const merged = mergeSecret(
      parseSecret(readFileSync(input, 'utf8')),
      name,
      process.env.SECRET_VALUE ?? '',
    );
    writePrivate(outJson, JSON.stringify(merged));
    writePrivate(outEnv, toEnvFile(merged));
  } catch (err) {
    // Only the message: it names the setting, never the value.
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}
