/**
 * The staff app is also handed out as a direct APK download (BRD §4.8: under
 * 30 MB). One universal APK carries every CPU's native libraries (~98 MB), so
 * release APKs are split per CPU: arm64-v8a for today's phones, armeabi-v7a
 * for older ones. The Play bundle (AAB) must not see the splits: Play splits it
 * itself, and the Android Gradle Plugin refuses to build a bundle while ABI
 * splits are on ("Multiple shrunk-resources files found", 1.0.12's AAB).
 *
 * What would make these fail: the splits block lost on the next prebuild; a
 * universal APK built anyway; the split applied to debug builds (an x86
 * emulator would get no APK) or to bundleRelease (no AAB at all); a second
 * block added by a second prebuild, or an older block kept by one.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const { addAbiSplits } = require('../plugins/withAbiSplits') as {
  addAbiSplits: (src: string) => string;
};

const TEMPLATE = `apply plugin: "com.android.application"

android {
    ndkVersion rootProject.ext.ndkVersion
    compileSdk rootProject.ext.compileSdkVersion
    defaultConfig {
        applicationId 'com.marzi.staff'
        versionCode 14
        versionName "1.0.11"
    }
    buildTypes {
        release {
            minifyEnabled true
        }
    }
}

dependencies {
    implementation("com.facebook.react:react-android")
}
`;

/** The `splits { … }` block, with its braces balanced. */
function splitsBlock(src: string): string {
  const start = src.indexOf('splits {');
  if (start < 0) return '';
  let depth = 0;
  for (let i = src.indexOf('{', start); i < src.length; i++) {
    if (src[i] === '{') depth++;
    if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  return '';
}

/**
 * Whether the block's `enable` condition holds when Gradle runs `task`. The
 * condition is `taskNames.any { … }` over a conjunction of
 * `it.toLowerCase().contains("…")` terms; anything else is refused, so a
 * rewrite of the condition fails here instead of being misread.
 */
function enabledFor(block: string, task: string): boolean {
  const body = block.match(/enable\s+gradle\.startParameter\.taskNames\.any\s*\{([^}]*)\}/)?.[1];
  if (!body) throw new Error('no enable condition in the splits block');
  return body.split('&&').every((term) => {
    const word = term.match(/^\s*it\.toLowerCase\(\)\.contains\("([^"]+)"\)\s*$/)?.[1];
    if (!word) throw new Error(`unrecognised term in the enable condition: ${term}`);
    return task.toLowerCase().includes(word);
  });
}

describe('withAbiSplits', () => {
  it('adds one splits block with arm64-v8a and armeabi-v7a, inside android {}', () => {
    const out = addAbiSplits(TEMPLATE);
    const block = splitsBlock(out);
    expect(block).toMatch(/abi\s*\{/);
    expect(block).toMatch(/include\s+["']arm64-v8a["'],\s*["']armeabi-v7a["']/);
    expect(block).toMatch(/reset\(\)/);
    // Inside android { … }, before dependencies.
    expect(out.indexOf('splits {')).toBeGreaterThan(out.indexOf('android {'));
    expect(out.indexOf('splits {')).toBeLessThan(out.indexOf('dependencies {'));
  });

  it('universalApk is false', () => {
    expect(splitsBlock(addAbiSplits(TEMPLATE))).toMatch(/universalApk\s+false/);
  });

  it.each([
    ['assembleRelease', true],
    [':app:assembleRelease', true],
    ['assembleDebug', false],
    ['bundleRelease', false],
    [':app:bundleRelease', false],
  ])(
    'splits the APK build only: %s → %s (debug runs on any emulator; the AAB builds)',
    (task, on) => {
      expect(enabledFor(splitsBlock(addAbiSplits(TEMPLATE)), task)).toBe(on);
    },
  );

  it('is idempotent on a second prebuild', () => {
    const once = addAbiSplits(TEMPLATE);
    expect(addAbiSplits(once)).toBe(once);
    expect(once.match(/splits \{/g)).toHaveLength(1);
  });

  it('a later prebuild replaces an older splits block with the current one', () => {
    // android/ is kept between builds (prebuild is not --clean), so the block
    // an earlier version of this plugin wrote is still there.
    const current = addAbiSplits(TEMPLATE);
    const older = current.replace(
      /enable [^\n]*/,
      'enable gradle.startParameter.taskNames.any { it.toLowerCase().contains("release") }',
    );
    expect(older).not.toBe(current);
    const out = addAbiSplits(older);
    expect(out).toBe(current);
    expect(enabledFor(splitsBlock(out), 'bundleRelease')).toBe(false);
  });

  it('is registered in app.config.ts, so it survives expo prebuild', () => {
    const config = readFileSync(join(__dirname, '..', 'app.config.ts'), 'utf8');
    expect(config).toContain("'./plugins/withAbiSplits'");
  });

  it('refuses a build.gradle without an android block instead of silently doing nothing', () => {
    expect(() => addAbiSplits('dependencies {}\n')).toThrow(/android/);
  });
});
