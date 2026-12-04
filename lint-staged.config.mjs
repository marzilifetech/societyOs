/**
 * Pre-commit: lint and format the staged files.
 *
 * Backend files are linted FROM backend/, as CI's `pnpm lint` does. ESLint's
 * bulk suppressions (backend/eslint-suppressions.json — the inline-@Body()
 * ratchet) are keyed by paths relative to the directory ESLint runs in, so
 * linting them from the repo root found no suppressions and blocked every
 * commit that touched one of those 18 controllers.
 */
const quote = (file) => JSON.stringify(file);
const isBackend = (file) => /[\\/]backend[\\/]/.test(file);

export default {
  '*.{ts,tsx}': (files) => {
    const backend = files.filter(isBackend);
    const rest = files.filter((file) => !isBackend(file));
    const commands = [];
    if (rest.length > 0) {
      commands.push(`eslint --flag v10_config_lookup_from_file --fix ${rest.map(quote).join(' ')}`);
    }
    if (backend.length > 0) {
      commands.push(`pnpm --dir backend exec eslint --fix ${backend.map(quote).join(' ')}`);
    }
    commands.push(`prettier --write ${files.map(quote).join(' ')}`);
    return commands;
  },
  '*.{json,md,css,yml,yaml}': 'prettier --write',
};
