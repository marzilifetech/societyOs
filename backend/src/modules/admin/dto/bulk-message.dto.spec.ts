/**
 * The "Message residents" body is validated. It was an inline
 * `@Body() dto: {...}`, which makes the global ValidationPipe a no-op.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { BulkMessageDto } from './admin.dto';

async function errorsFor(body: object): Promise<string[]> {
  const errors = await validate(plainToInstance(BulkMessageDto, body));
  return errors.map((e) => e.property);
}

describe('BulkMessageDto', () => {
  it('accepts a selected-residents push', async () => {
    await expect(
      errorsFor({ target: 'SELECTED', residentIds: ['r1'], message: 'Hi', channel: 'PUSH' }),
    ).resolves.toEqual([]);
  });

  it('rejects SMS, which is not implemented (it used to report 0 sent, silently)', async () => {
    await expect(
      errorsFor({ residentIds: ['r1'], message: 'Hi', channel: 'SMS' }),
    ).resolves.toContain('channel');
  });

  it('rejects an empty or over-long message', async () => {
    await expect(
      errorsFor({ residentIds: ['r1'], message: '', channel: 'PUSH' }),
    ).resolves.toContain('message');
    await expect(
      errorsFor({ residentIds: ['r1'], message: 'x'.repeat(1001), channel: 'PUSH' }),
    ).resolves.toContain('message');
  });

  it('caps the number of residents in one request', async () => {
    const ids = Array.from({ length: 5001 }, (_, i) => `r${i}`);
    await expect(
      errorsFor({ residentIds: ids, message: 'Hi', channel: 'PUSH' }),
    ).resolves.toContain('residentIds');
  });
});
