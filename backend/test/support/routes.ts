import { readFileSync } from 'fs';
import { join } from 'path';

export interface SnapshotRoute {
  method: string;
  path: string;
  roles: string[];
  perms: string[];
  /** Path parameter names, e.g. ['id'] for /v1/admin/residents/:id */
  params: string[];
}

/**
 * Reads the committed route manifest emitted by scripts/emit-contract.ts.
 *
 * Driving the suite off the manifest rather than a hand-written list means a new route is
 * covered the moment it is emitted — including routes in the 22 modules that have no specs
 * at all.
 */
export function loadRoutes(): SnapshotRoute[] {
  const file = join(__dirname, '..', '..', 'contract', 'routes.snapshot.txt');
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'))
    .map((line) => {
      const [left, rolesPart = '', permsPart = ''] = line.split('|').map((s) => s.trim());
      const [method, path] = left.split(/\s+/);
      const list = (s: string) => {
        const v = s.split('=')[1] ?? '';
        return v === '-' || v === '' ? [] : v.split(',');
      };
      return {
        method,
        path,
        roles: list(rolesPart),
        perms: list(permsPart),
        params: [...path.matchAll(/:([A-Za-z0-9_]+)/g)].map((m) => m[1]),
      };
    });
}
