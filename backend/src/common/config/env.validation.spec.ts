/**
 * What would make these fail: MARZI_CHANNEL_KEY made required (a server
 * without it would refuse to boot, though only the "already signed in"
 * booking link needs it), or dropped from the schema, where it documents
 * what the booking link reads.
 */
import { envValidationSchema } from './env.validation';

const BOOTABLE = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/societyos_test',
  JWT_SECRET: 'x'.repeat(32),
  JWT_REFRESH_SECRET: 'y'.repeat(32),
  REDIS_URL: 'redis://127.0.0.1:6379',
  AWS_REGION: 'ap-south-1',
};

describe('MARZI_CHANNEL_KEY', () => {
  it('is declared in the schema', () => {
    const keys = envValidationSchema.describe().keys as Record<string, unknown>;
    expect(keys).toHaveProperty('MARZI_CHANNEL_KEY');
  });

  it('is optional: a server without it boots', () => {
    const { error } = envValidationSchema.validate(BOOTABLE, { allowUnknown: true });
    expect(error).toBeUndefined();
  });

  it('may be empty, and is kept as given when set', () => {
    expect(
      envValidationSchema.validate({ ...BOOTABLE, MARZI_CHANNEL_KEY: '' }, { allowUnknown: true })
        .error,
    ).toBeUndefined();
    const { value } = envValidationSchema.validate(
      { ...BOOTABLE, MARZI_CHANNEL_KEY: 'k-123' },
      { allowUnknown: true },
    );
    expect(value.MARZI_CHANNEL_KEY).toBe('k-123');
  });
});
