/**
 * Release builds ask Apple for PRODUCTION push tokens.
 *
 * app.config.ts derives the iOS `aps-environment` entitlement from
 * APP_VARIANT and defaults to `development`. The production EAS profile never
 * set it, so a store build could carry sandbox tokens that the production
 * APNs gateway rejects. The backend now tries both environments, but the
 * build should still be right.
 */

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const eas = JSON.parse(readFileSync(join(__dirname, '..', 'eas.json'), 'utf8')) as {
  build: Record<string, { env?: Record<string, string> }>;
};

function entitlementsFor(variant: string | undefined): Record<string, unknown> {
  const previous = process.env.APP_VARIANT;
  if (variant === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variant;
  try {
    const configFn = require('../app.config').default as (ctx: { config: object }) => {
      ios?: { entitlements?: Record<string, unknown> };
    };
    return configFn({ config: { ios: {} } }).ios?.entitlements ?? {};
  } finally {
    if (previous === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = previous;
  }
}

describe('release configuration', () => {
  it('sets APP_VARIANT=production in the production EAS profile', () => {
    expect(eas.build.production.env?.APP_VARIANT).toBe('production');
  });

  it('maps APP_VARIANT=production to the production APNs environment', () => {
    expect(entitlementsFor('production')['aps-environment']).toBe('production');
    expect(entitlementsFor(undefined)['aps-environment']).toBe('development');
  });
});

/**
 * Sign-in is the phone number and the SMS code, nothing else. The fingerprint
 * / device-PIN prompt was removed at residents' request; these keep the module
 * (and the permissions it brings) from creeping back in.
 */
describe('no biometric sign-in', () => {
  const root = join(__dirname, '..');
  const appJson = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')) as {
    expo: { plugins: (string | [string, unknown])[]; android: { blockedPermissions?: string[] } };
  };
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };

  it('has no expo-local-authentication dependency or plugin', () => {
    expect(pkg.dependencies?.['expo-local-authentication']).toBeUndefined();
    expect(pkg.devDependencies?.['expo-local-authentication']).toBeUndefined();
    const plugins = appJson.expo.plugins.map((p) => (Array.isArray(p) ? p[0] : p));
    expect(plugins).not.toContain('expo-local-authentication');
  });

  it('blocks biometric permissions', () => {
    expect(appJson.expo.android.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
      ]),
    );
  });

  it('no file under src/ or app/ imports expo-local-authentication', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          if (readFileSync(path, 'utf8').includes('expo-local-authentication')) {
            offenders.push(path.slice(root.length + 1));
          }
        }
      }
    };
    walk(join(root, 'src'));
    walk(join(root, 'app'));
    expect(offenders).toEqual([]);
  });
});
