/**
 * The staff app is also handed out as a direct APK download (BRD §4.8: under
 * 30 MB). One universal APK carries every CPU's native libraries (~98 MB), so
 * release APKs are split per CPU: arm64-v8a for today's phones, armeabi-v7a
 * for older ones. The Play bundle (AAB) is untouched — Play splits it itself.
 *
 * What would make these fail: the splits block lost on the next prebuild; a
 * universal APK built anyway; the split applied to debug builds (an x86
 * emulator would get no APK); a second block added by a second prebuild.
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

  it('splits release builds only, so a debug build still runs on any emulator', () => {
    expect(splitsBlock(addAbiSplits(TEMPLATE))).toMatch(
      /enable\s+gradle\.startParameter\.taskNames\.any\s*\{[^}]*[Rr]elease/,
    );
  });

  it('is idempotent on a second prebuild', () => {
    const once = addAbiSplits(TEMPLATE);
    expect(addAbiSplits(once)).toBe(once);
    expect(once.match(/splits \{/g)).toHaveLength(1);
  });

  it('is registered in app.config.ts, so it survives expo prebuild', () => {
    const config = readFileSync(join(__dirname, '..', 'app.config.ts'), 'utf8');
    expect(config).toContain("'./plugins/withAbiSplits'");
  });

  it('refuses a build.gradle without an android block instead of silently doing nothing', () => {
    expect(() => addAbiSplits('dependencies {}\n')).toThrow(/android/);
  });
});
