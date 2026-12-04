/**
 * WhatsApp is not integrated, and the service must say so.
 *
 * With the Twilio variables set, the stub used to return `{ sent: true }`
 * without calling anything — so a notice could be reported as delivered on
 * WhatsApp when nothing was sent. Until a real provider is wired in, every
 * send reports `sent: false` and the service is unavailable.
 */

import { WhatsAppService } from './whatsapp.service';

describe('WhatsAppService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      TWILIO_ACCOUNT_SID: 'sid',
      TWILIO_AUTH_TOKEN: 'token',
      TWILIO_WA_FROM: '+14155238886',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('is unavailable even with Twilio credentials set', () => {
    expect(new WhatsAppService().isAvailable()).toBe(false);
  });

  it('never claims a message was sent', async () => {
    await expect(new WhatsAppService().sendMessage('+919999999999', 'Notice')).resolves.toEqual({
      sent: false,
      reason: 'whatsapp_not_implemented',
    });
  });

  it('reports a broadcast as sent to nobody', async () => {
    await expect(
      new WhatsAppService().broadcastToSociety(['+911', '+912'], 'Broadcast'),
    ).resolves.toEqual({ sent: 0, failed: 2 });
  });
});
