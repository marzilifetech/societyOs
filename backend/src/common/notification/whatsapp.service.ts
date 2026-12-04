import { Injectable } from '@nestjs/common';

/**
 * WhatsApp delivery — NOT integrated yet.
 *
 * There is no WhatsApp provider behind this service. It used to return
 * `{ sent: true }` whenever the Twilio variables were set without calling
 * anything, so a notice could be reported as delivered on WhatsApp when
 * nothing was sent. It now says so honestly: `isAvailable()` is false and
 * every send reports `sent: false`. Callers check `isAvailable()` before doing
 * any work for it.
 *
 * To integrate: implement `sendMessage` against the provider's API, make
 * `isAvailable()` reflect real configuration, and update the spec.
 */
@Injectable()
export class WhatsAppService {
  isAvailable(): boolean {
    return false;
  }

  async sendMessage(_to: string, _body: string): Promise<{ sent: boolean; reason?: string }> {
    return { sent: false, reason: 'whatsapp_not_implemented' };
  }

  async broadcastToSociety(
    phones: string[],
    _body: string,
  ): Promise<{ sent: number; failed: number }> {
    return { sent: 0, failed: phones.length };
  }
}
