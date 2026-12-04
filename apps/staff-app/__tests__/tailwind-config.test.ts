/**
 * This app's real Tailwind config, resolved the way NativeWind resolves it.
 *
 * Pins two things the component suites cannot see, because
 * react-native-css-interop is mocked there:
 *  - the brand ramp stays addressable: a token change once collapsed
 *    `colors.primary` to a single string and every `bg-primary-500` class
 *    compiled to nothing;
 *  - classes used only inside @marzi/ui-native are not purged, because the
 *    library's source is in `content`.
 */

import resolveConfig from 'tailwindcss/resolveConfig';

// nativewind/theme reads from react-native-css-interop, which this suite mocks.
jest.mock('nativewind/theme', () => ({ hairlineWidth: () => 1 }));

const config = require('../tailwind.config.js');

const { theme, content } = resolveConfig(config) as unknown as {
  theme: { colors: Record<string, unknown> };
  content: { files: string[] };
};

describe('tailwind config', () => {
  it.each(['primary', 'secondary'])('keeps the %s ramp stops and its DEFAULT', (name) => {
    const ramp = theme.colors[name] as Record<string, unknown>;
    expect(typeof ramp).toBe('object');
    expect(typeof ramp['500']).toBe('string');
    expect(typeof ramp['50']).toBe('string');
    expect(typeof ramp.DEFAULT).toBe('string');
  });

  it('scans the shared native component library for class names', () => {
    expect(content.files.some((glob) => glob.includes('packages/ui-native/src'))).toBe(true);
  });
});
