import { Injectable } from '@nestjs/common';

import type { SendableCategory } from '../../common/notification/notification-categories';
import { PushService } from '../../common/notification/push.service';

/**
 * Thin adapter some modules use to notify one user. Everything goes through
 * PushService, which applies opt-outs, quiet hours, inbox rows and the
 * FCM/APNs routing.
 *
 * `sendToToken`, `sendToMultiple`, `sendSosAlert` and `broadcastSos` were
 * removed: none had a caller, and the first three called firebase-admin
 * directly — no inbox row, no opt-out, no APNs, errors swallowed — so any new
 * caller would have silently bypassed every rule above.
 */
@Injectable()
export class NotificationService {
  constructor(private push: PushService) {}

  /** Push one user (critical messages bypass opt-outs and quiet hours). */
  notifyUser(
    userId: string,
    title: string,
    body: string,
    opts?: { category?: SendableCategory; critical?: boolean; data?: Record<string, string> },
  ) {
    return this.push.send(
      userId,
      { title, body, category: opts?.category, critical: opts?.critical },
      opts?.data,
    );
  }
}
