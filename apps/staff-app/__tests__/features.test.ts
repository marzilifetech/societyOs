/**
 * HEALTH_ENABLED follows the distribution channel: the doctor portal ships in
 * the direct APK only. The Play build must keep it off, because the Play
 * Console Health Apps declaration says the app has no health features.
 *
 * What would make these fail: the portal turned on for a Play build (or for a
 * build that says nothing about its channel); the APK build losing it.
 */
function healthFor(extra: Record<string, unknown> | undefined): boolean {
  let enabled = false;
  jest.isolateModules(() => {
    jest.doMock('expo-constants', () => ({
      __esModule: true,
      default: { expoConfig: extra === undefined ? undefined : { extra } },
    }));
    enabled = require('../src/lib/features').HEALTH_ENABLED;
  });
  jest.dontMock('expo-constants');
  return enabled;
}

describe('HEALTH_ENABLED follows the channel', () => {
  it('is on in the direct APK', () => {
    expect(healthFor({ distribution: 'apk' })).toBe(true);
  });

  it.each([
    ['the play channel', { distribution: 'play' }],
    ['a build that names no channel', {}],
    ['no app config at all', undefined],
    ['a channel it does not know', { distribution: 'APK ' }],
  ])('is off for %s', (_label, extra) => {
    expect(healthFor(extra)).toBe(false);
  });
});
